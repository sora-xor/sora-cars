import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { roadSide } from '../src/game/three/terrain';
import { periodCityRouteFrame, type PeriodCityPose } from '../src/game/three/period-city/layout';

/** A road that bends one way and then back (radius 90 m), poses every 2.5 m, advancing along (sin h, cos h). */
function windingRoad(): PeriodCityPose[] {
  const poses: PeriodCityPose[] = [];
  let x = 0, z = 0, heading = .4;
  for (let p = 0; p <= 600; p += 2.5) {
    poses.push({ p, x, y: 0, z, heading, width: 4 });
    heading += (p < 300 ? 1 : -1) * 2.5 / 90;
    x += Math.sin(heading) * 2.5; z += Math.cos(heading) * 2.5;
  }
  return poses;
}

test('the slope terrain puts a point on the side of the road the period city does', () => {
  const poses = windingRoad(), frame = periodCityRouteFrame({ length: 600, circuit: false, poses }, 60);
  // The hillside's stations stand every 5 m and decide by the nearest one (terrain.ts createSlopeTerrain).
  const stations = poses.filter((_, i) => i % 2 === 0);
  let seed = 7, checked = 0;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 500; k++) {
    const at = poses[20 + Math.floor(random() * (poses.length - 40))]!, offset = (random() < .5 ? -1 : 1) * (at.width + 3 + random() * 40);
    const x = at.x + Math.cos(at.heading) * offset + (random() - .5) * 4, z = at.z - Math.sin(at.heading) * offset + (random() - .5) * 4;
    const route = frame(x, z);
    assert.ok(route, `no route frame at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    let nearest = stations[0]!;
    for (const station of stations) if (Math.hypot(x - station.x, z - station.z) < Math.hypot(x - nearest.x, z - nearest.z)) nearest = station;
    assert.equal(roadSide(x, z, nearest), route.side, `side at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    assert.equal(route.side, Math.sign(offset), 'the offset side');
    checked++;
  }
  assert.equal(checked, 500);
});

test('switchback sampling preserves nearest-station ties, reach and clearance across grid cells', async t => {
  // Load the generated geometry through Vite so the ground material sees its asset base URL.
  const { module: { createSlopeTerrain } } = await runnerImport<typeof import('../src/game/three/terrain')>(
    fileURLToPath(new URL('../src/game/three/terrain.ts', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const poses = [10, -10, -6, 200].map((x, i) => ({ x, z: i === 2 ? 8 : 0, p: i * 40, y: 5 + i, heading: 0, width: i === 1 ? 40 : 4 }));
  let nearest = -1, enabled = true, calls = 0;
  const slope = createSlopeTerrain(poses, [], p => { nearest = p; calls++; return enabled; });
  assert.ok(Number.isFinite(slope.heightAt(0, 0)));
  // All of the first three stations are 10 metres away. The negative x cell wins, then road order within it.
  assert.equal(nearest, 40);
  assert.ok(Number.isFinite(slope.heightAt(.01, 0)));
  assert.equal(nearest, 0);
  assert.ok(Number.isFinite(slope.heightAt(-140, 0)));
  const callsAtReach = calls;
  assert.ok(Number.isNaN(slope.heightAt(-140.001, 0)));
  assert.equal(calls, callsAtReach);
  enabled = false;
  assert.ok(Number.isNaN(slope.heightAt(0, 0)));
  enabled = true;
  assert.ok(Number.isFinite(slope.heightAt(0, 0)));
  assert.equal(calls, callsAtReach + 2);
  // The wide station tests the exact radius on both sides of the short-range index cutoff.
  for (const margin of [-3, 0, 3, 9.999, 10, 10.001, 130, 131, 210]) for (const x of [-200, -40.001, -40, -39.999, -25, -14, -10, 0, 25, 360]) {
    for (const p of [10, 40, 70]) {
      const clear = !poses.some(s => {
        const distance = Math.hypot(x - s.x, s.z);
        return Math.abs(s.p - p) > 30 && distance <= 20 + margin && distance < s.width + margin;
      });
      assert.equal(slope.clearOfOtherLegs(x, 0, p, margin), clear, `x=${x}, p=${p}, margin=${margin}`);
    }
  }
});
