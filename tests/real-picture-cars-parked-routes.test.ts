import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { publishedStreetBundle } from './helpers/published-street';
import { createGroundHeightSampler } from '../src/game/three/ground-sampler';
import { createUrbanGround } from '../src/game/three/urban-ground';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { createPeriodCityLayout, periodCityGroundCut, periodCityOpenRuns, type PeriodDistrict, type PeriodSide } from '../src/game/three/period-city/layout';
import { KIND_SIZE, parkedSpots, type ParkedSpot } from '../src/game/three/real/parked-spots';

/** A route's course and its real-picture city layout, as the game builds them (tests/finish-pass-r25-city.test.ts's cityCourse). */
function realCourse(id: string) {
  const track = publishedStreetBundle(id).track, samples = track.samples, scene = streetScene(id)!;
  const poses = samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000, y: s.elevationMm! / 1000,
    heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 }));
  const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
  const sectorAt = (p: number) => {
    const mm = ((p % course.length) + course.length) % course.length * 1000;
    let lo = 0, hi = samples.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >>> 1; if (samples[mid]!.progressMm! <= mm) lo = mid; else hi = mid - 1; }
    return samples[lo]!.sector!;
  };
  const districtAt = (p: number, side: PeriodSide): PeriodDistrict => {
    const lap = course.circuit ? ((p % course.length) + course.length) % course.length : p;
    const override = (scene.overrides ?? []).find(item => item.side === side && lap >= item.from && lap < item.to);
    if (override) return override.district;
    const row = scene.districts[sectorAt(p)] ?? scene.districts[0]!;
    return side < 0 ? row.right : row.left;
  };
  const open = periodCityOpenRuns(course, districtAt);
  const ground = createUrbanGround(poses, new THREE.MeshBasicMaterial(),
    periodCityGroundCut(course, open, scene.crossings, scene.street?.forestBanks, scene.street?.canals ?? []));
  const layout = createPeriodCityLayout(course, { districtAt, groundHeightAt: createGroundHeightSampler(ground), open, crossings: scene.crossings,
    landmarks: scene.landmarks, street: scene.street, real: true });
  return { course, layout };
}

/** How far a point lies beyond the driven road's edge (negative over the road; at most 4 m reported): each pair of poses' quad. */
function roadBeyond(poses: readonly { x: number; z: number; heading: number; width: number }[]): (x: number, z: number) => number {
  const edge = (i: number, side: number) => { const p = poses[i]!, l = side * p.width; return [p.x + Math.cos(p.heading) * l, p.z - Math.sin(p.heading) * l] as const; };
  const quads: (readonly (readonly [number, number])[])[] = [], cells = new Map<string, number[]>(), size = 16;
  for (let i = 0; i + 1 < poses.length; i++) {
    const q = [edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), edge(i, 1)];
    const xs = q.map(c => c[0]), zs = q.map(c => c[1]);
    for (let cx = Math.floor((Math.min(...xs) - 4) / size); cx <= Math.floor((Math.max(...xs) + 4) / size); cx++)
      for (let cz = Math.floor((Math.min(...zs) - 4) / size); cz <= Math.floor((Math.max(...zs) + 4) / size); cz++) {
        const key = `${cx},${cz}`, list = cells.get(key) ?? []; list.push(quads.length); cells.set(key, list);
      }
    quads.push(q);
  }
  return (x, z) => {
    let inside = false, nearest = 4;
    for (const index of cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? []) {
      const q = quads[index]!;
      let crossings = false;
      for (let i = 0, j = 3; i < 4; j = i++) {
        const [ax, az] = q[i]!, [bx, bz] = q[j]!;
        if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) crossings = !crossings;
      }
      inside ||= crossings;
      for (const [[ax, az], [bx, bz]] of [[q[0]!, q[1]!], [q[3]!, q[2]!]] as const) {
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        nearest = Math.min(nearest, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
    }
    return inside ? -nearest : nearest;
  };
}

/** A parked car's footprint corners and side midpoints on the ground (its nose down (sin yaw, cos yaw)). */
function footprint(spot: ParkedSpot): [number, number][] {
  const [half, length] = KIND_SIZE[spot.kind], s = Math.sin(spot.yaw), c = Math.cos(spot.yaw);
  const points: [number, number][] = [];
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]] as const)
    points.push([spot.x + u * half * c + v * length * s, spot.z - u * half * s + v * length * c]);
  return points;
}

test('fourth pass: every route plans its parked cars at once (Aizu included), none inside the driven width', { timeout: 600_000 }, () => {
  const clear = .3;
  for (const id of ['tokyo-1986', 'kyoto-1986', 'nara-1986', 'aizu-wakamatsu-1986', 'irohazaka-1986']) {
    const { course, layout } = realCourse(id), beyond = roadBeyond(course.poses);
    const started = performance.now();
    const spots = parkedSpots(layout);
    // Aizu's castle-moat car parks included: the planning is a few milliseconds, never a stall of the load.
    assert.ok(performance.now() - started < 1000, `${id} planned in ${(performance.now() - started).toFixed(0)} ms`);
    assert.ok(spots.length > 0, `${id} parks no car`);
    for (const spot of spots) for (const [x, z] of footprint(spot)) {
      const d = beyond(x, z);
      assert.ok(d >= clear, `${id}: a ${spot.kind} at ${spot.p.toFixed(0)} m reaches ${d.toFixed(2)} m beyond the road's edge (the driven width is the road)`);
    }
  }
});
