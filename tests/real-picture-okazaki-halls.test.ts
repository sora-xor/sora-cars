import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { HANAMIKOJI } from '../src/game/three/period-city/ichiriki';
import { buildLandmark, type PeriodLandmarkKind } from '../src/game/three/period-city/landmarks';
import { landmarkFootprint, seeded, type PeriodFootprint } from '../src/game/three/period-city/layout';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { RC_ROOM_GLSL } from '../src/game/three/real/city-glsl';
import { publishedStreetBundle } from './helpers/published-street';

/** Real positions (world/research/routes/kyoto-1986.md) and the height each may reach (m). */
const SITES = [
  { kind: 'modern-art-museum', lat: 35.01235, lon: 135.78196, low: 17, high: 24.4 },
  { kind: 'prefectural-library', lat: 35.01296, lon: 135.78201, low: 13, high: 16 },
  { kind: 'kyoto-kaikan', lat: 35.01435, lon: 135.78101, low: 20, high: 24 },
  { kind: 'ichiriki', lat: 35.0036, lon: 135.77522, low: 8, high: 11 },
] as const satisfies readonly { kind: PeriodLandmarkKind; lat: number; lon: number; low: number; high: number }[];

const samples = publishedStreetBundle('kyoto-1986').track.samples;
const poses = samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000, y: s.elevationMm! / 1000,
  heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 }));
const course = { length: publishedStreetBundle('kyoto-1986').track.lengthMm / 1000, circuit: true, poses };
const inside = (f: PeriodFootprint, x: number, z: number, margin = 0) => {
  const dx = x - f.x, dz = z - f.z, c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return Math.abs(dx * c - dz * s) < f.halfX + margin && Math.abs(dx * s + dz * c) < f.halfZ + margin;
};

test('Kyoto’s 1986 halls and Ichiriki stand where they really stood, off the road in both seasons', () => {
  const origin = { lat: 34.9871862, lon: 135.758451 };
  for (const summer of [false, true]) {
    const sites = streetScene('kyoto-1986', summer, true)!.landmarks;
    for (const pin of SITES) {
      const site = sites.find(l => l.kind === pin.kind)!, f = landmarkFootprint(course, site);
      const real = realBearing(origin, pin.lat, pin.lon);
      assert.ok(inside(f, real.x, real.z), `${pin.kind} covers its surveyed centre`);
      for (const pose of poses) for (const side of [-1, 0, 1]) {
        const l = side * pose.width;
        assert.ok(!inside(f, pose.x + Math.cos(pose.heading) * l, pose.z - Math.sin(pose.heading) * l, .5), `${pin.kind} is clear of the road at ${pose.p}`);
      }
    }
  }
});

test('the four buildings fit their lots, and the modern art museum stays below the great torii', () => {
  const previous = getPicture(), sites = streetScene('kyoto-1986', false, true)!.landmarks;
  try {
    for (const picture of ['real', 'pixel'] as const) for (const pin of SITES) {
      setPicture(picture);
      const site = sites.find(l => l.kind === pin.kind)!, b = new CityMeshBuilder(0, 0);
      buildLandmark(b, pin.kind, seeded(1986));
      assert.ok(b.triangles < 5000, `${pin.kind}: ${b.triangles} triangles`);
      let height = 0;
      for (const mesh of b.finish().values()) {
        mesh.computeBoundingBox();
        const { min, max } = mesh.boundingBox!;
        assert.ok([min.x, min.y, min.z, max.x, max.y, max.z].every(Number.isFinite));
        assert.ok(min.x >= -site.length / 2 - 1.3 && max.x <= site.length / 2 + 1.3, `${pin.kind} length ${min.x} to ${max.x}`);
        assert.ok(min.z >= -site.clearance && max.z <= site.depth + 1.3, `${pin.kind} depth ${min.z} to ${max.z}`);
        height = Math.max(height, max.y);
        mesh.dispose();
      }
      assert.ok(height > pin.low && height < pin.high, `${pin.kind} is ${height} m high`);
    }
  } finally { setPicture(previous); }
});

test('Hanamikōji stays open beside Ichiriki', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'ichiriki', seeded(1986));
  for (const mesh of b.finish().values()) {
    const p = mesh.getAttribute('position');
    for (let i = 0; i < p.count; i++)
      if (p.getX(i) < HANAMIKOJI.to - 1.2) assert.ok(p.getY(i) < .2, 'only paving across the lane');
    mesh.dispose();
  }
});

test('no office shows the bottled water cooler painted in the sixth room', () => {
  const [, from, a, b, start, width] = RC_ROOM_GLSL.match(/at\.x > ([\d.]+)\) at\.x = mix\(([\d.]+), ([\d.]+), \(at\.x - ([\d.]+)\) \/ ([\d.]+)\)/)!.map(Number);
  // The cooler stands from .72 to .94 across its tile (public/assets/r26/city/rooms-v1.webp), the framed print ends at .61.
  const shown = (x: number) => .02 + .96 * (x > from! ? a! + (b! - a!) * (x - start!) / width! : x);
  for (let x = 0; x <= 1; x += .01) assert.ok(shown(x) < .7, `${x} shows ${shown(x)}`);
  assert.ok(.02 + .96 * a! > .605 && .02 + .96 * b! < .66, 'the cover is bare partition');
});
