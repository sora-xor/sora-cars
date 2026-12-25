import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark, type PeriodLandmarkKind } from '../src/game/three/period-city/landmarks';
import { landmarkFootprint, seeded, type PeriodFootprint } from '../src/game/three/period-city/layout';
import { PREFECTURE } from '../src/game/three/period-city/nara-civic';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const ORIGIN = { lat: 34.6819736, lon: 135.8189031 };
/** Real positions (world/research/routes/nara-1986.md), the side of the road, and the height each may reach (m). */
const SITES = [
  { kind: 'nara-museum', side: -1, lat: 34.68366, lon: 135.83666, low: 16, high: 20, most: 2000 },
  { kind: 'nara-prefecture', side: 1, lat: 34.68515, lon: 135.83286, low: 36, high: 42, most: 24000 },
] as const satisfies readonly { kind: PeriodLandmarkKind; side: 1 | -1; lat: number; lon: number; low: number; high: number; most: number }[];

const { track } = publishedStreetBundle('nara-1986');
const poses = track.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000, y: s.elevationMm! / 1000,
  heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 }));
const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
const inside = (f: PeriodFootprint, x: number, z: number, margin = 0) => {
  const dx = x - f.x, dz = z - f.z, c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return Math.abs(dx * c - dz * s) < f.halfX + margin && Math.abs(dx * s + dz * c) < f.halfZ + margin;
};
const bounds = (kind: PeriodLandmarkKind) => {
  const b = new CityMeshBuilder(0, 0), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  buildLandmark(b, kind, seeded(1986));
  for (const mesh of b.finish().values()) {
    mesh.computeBoundingBox();
    const { min, max } = mesh.boundingBox!;
    [min.x, min.y, min.z].forEach((v, i) => { low[i] = Math.min(low[i]!, v); });
    [max.x, max.y, max.z].forEach((v, i) => { high[i] = Math.max(high[i]!, v); });
    mesh.dispose();
  }
  return { low, high, triangles: b.triangles };
};

test('the National Museum hall and the Prefectural Office stand on their real sites, clear of the road', () => {
  for (const summer of [false, true]) for (const picture of [false, true]) {
    const sites = streetScene('nara-1986', summer, picture)!.landmarks;
    for (const pin of SITES) {
      const site = sites.find(l => l.kind === pin.kind)!, f = landmarkFootprint(course, site), real = realBearing(ORIGIN, pin.lat, pin.lon);
      assert.equal(site.side, pin.side);
      assert.ok(inside(f, real.x, real.z), `${pin.kind} covers its surveyed centre`);
      for (const pose of poses) for (const side of [-1, 0, 1]) {
        const l = side * pose.width;
        assert.ok(!inside(f, pose.x + Math.cos(pose.heading) * l, pose.z - Math.sin(pose.heading) * l, .5), `${pin.kind} is clear of the road at ${pose.p}`);
      }
    }
  }
});

test('both buildings fit the ground reserved for them in every picture', () => {
  const previous = getPicture(), sites = streetScene('nara-1986', false, true)!.landmarks;
  try {
    for (const picture of ['real', 'clean', 'pixel'] as const) for (const pin of SITES) {
      setPicture(picture);
      const site = sites.find(l => l.kind === pin.kind)!, { low, high, triangles } = bounds(pin.kind);
      assert.ok([...low, ...high].every(Number.isFinite) && triangles < pin.most, `${pin.kind}: ${triangles} triangles`);
      assert.ok(low[0]! >= -site.length / 2 - .5 && high[0]! <= site.length / 2 + .5, `${pin.kind} length ${low[0]} to ${high[0]}`);
      assert.ok(low[2]! >= -.5 && high[2]! <= site.depth + 1, `${pin.kind} depth ${low[2]} to ${high[2]}`);
      assert.ok(high[1]! > pin.low && high[1]! < pin.high, `${pin.kind} is ${high[1]} m high`);
    }
  } finally { setPicture(previous); }
});

test('the ground between the road and the office stays an open car park', () => {
  const b = new CityMeshBuilder(0, 0), { carPark, grade } = PREFECTURE;
  buildLandmark(b, 'nara-prefecture', seeded(1986));
  for (const mesh of b.finish().values()) {
    const p = mesh.getAttribute('position');
    for (let i = 0; i < p.count; i++)
      if (p.getZ(i) > 1 && p.getZ(i) < carPark.z1) assert.ok(p.getY(i) - p.getX(i) * grade < 1.7, `only parked cars at ${p.getX(i)}, ${p.getZ(i)}`);
    mesh.dispose();
  }
});
