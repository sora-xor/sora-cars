import assert from 'node:assert/strict';
import test from 'node:test';
import { publishedStreetBundle } from './helpers/published-street';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, periodCityRouteFrame } from '../src/game/three/period-city/layout';
import { wakakusa } from '../src/game/three/period-city/wakakusa';

test('Wakakusa park scenery keeps off both sides of the hairpin and agrees across chunk boundaries', () => {
  const { track } = publishedStreetBundle('nara-1986');
  const poses = track.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000,
    y: s.elevationMm! / 1000, heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 }));
  const course = { poses, circuit: false, length: track.lengthMm / 1000 };
  const layout = createPeriodCityLayout(course, { districtAt: () => 'park', groundHeightAt: () => null });
  const frame = periodCityRouteFrame(course, 55);
  const run = { district: 'park', side: -1, start: 5580, end: course.length } as const;
  function build(from: number, to: number) {
    const b = new CityMeshBuilder(0, 0);
    wakakusa(b, layout, run, from, to);
    const mesh = b.finish();
    const lamps = Array.from(mesh.get('lamp')!.getAttribute('position').array);
    for (const geometry of mesh.values()) {
      const a = geometry.getAttribute('position');
      for (let i = 0; i < a.count; i++)
        assert.ok(frame(a.getX(i), a.getZ(i))!.beyond > 2.8, 'the viewing shelters stand behind the footpath');
      geometry.dispose();
    }
    for (let i = 0; i < b.flora.length; i += 10)
      assert.ok(frame(b.flora[i + 1]!, b.flora[i + 3]!)!.beyond > 3, 'the roadside trees clear the walk');
    return { lamps, flora: b.flora };
  }
  const all = build(run.start, run.end), start = build(run.start, 5911), end = build(5911, run.end);
  assert.ok(all.lamps.length > 0 && all.flora.length > 0);
  assert.deepEqual(all.lamps, start.lamps.concat(end.lamps));
  assert.deepEqual(all.flora, start.flora.concat(end.flora));
});
