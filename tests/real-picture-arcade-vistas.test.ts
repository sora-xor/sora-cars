import assert from 'node:assert/strict';
import test from 'node:test';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { paintedRidges } from '../src/game/three/real/painted-ridges';
import { PASS_SUN } from '../src/game/three/real/sunrise';
import { portSkyline } from '../src/game/three/real/port-skyline';
import { basinShore } from '../src/game/three/real/port-cranes';

test('the upper Hakone bank rolls below the lower road before the outer mesh ends', () => {
  const poses = courseDrawing(localArcadeCourse(0));
  const bank = () => ({ edge: Infinity, flat: false });
  const original = createArcadeGroundField(poses, bank);
  const valley = createArcadeGroundField(poses, bank, 104);
  // Sightline from the bend at 3375 m to the outside of the 4435 m turn.
  const eye = poses.find(p => p.p === 3375)!;
  const upper = poses.find(p => p.p === 4435)!;
  assert.ok(original.heightAt(-2131,1696)! > eye.y + 50);
  assert.ok(valley.heightAt(-2131,1696)! < eye.y);
  for (const road of [eye, upper]) {
    for (const offset of [-55, -road.width, 0, road.width, 55]) {
      const x = road.x + Math.cos(road.heading) * offset;
      const z = road.z - Math.sin(road.heading) * offset;
      assert.deepEqual(valley.sample(x,z), original.sample(x,z));
    }
  }
});

test('both distant Hakone roads follow a continuous grade independent of tree height', () => {
  const mountain = paintedRidges(false, courseDrawing(localArcadeCourse(0)), 'hakone');
  try {
    const { artwork, band, position } = mountain.geometry.attributes;
    let runs = 0, bends = 0, previous = false;
    for (let i = 1; i < artwork.count; i += 2) {
      const lit = artwork.getZ(i) > .99;
      if (lit) {
        assert.equal(band.getX(i), 2);
        assert.equal(artwork.getY(i), artwork.getY(i - 1));
        if (!previous) runs++;
        else {
          const dx = artwork.getX(i) - artwork.getX(i - 2);
          const dy = artwork.getY(i) - artwork.getY(i - 2);
          assert.ok(dx > 0 && Math.abs(dy / dx) < .28);
          if (artwork.getX(i - 2) < -510 && artwork.getX(i) >= -510) {
            assert.ok(artwork.getY(i) + 23 < position.getY(i));
            bends++;
          }
        }
      }
      previous = lit;
    }
    assert.equal(runs, 2);
    assert.equal(bends, 2);
  } finally {
    mountain.geometry.dispose();
    mountain.material.dispose();
  }
});

test('both approaches to Hakone keep a low opening between the upper slopes', () => {
  const mountain = paintedRidges(false, courseDrawing(localArcadeCourse(0)), 'hakone');
  try {
    const { position, band } = mountain.geometry.attributes;
    for (const bearing of [1.48, 4.65]) {
      for (const layer of [0, 1, 2]) {
        // Average over five degrees so an individual tree cannot change
        // the skyline test. Compare slopes from the same valley datum.
        function slope(offset: number) {
          let sum = 0, count = 0;
          for (let i = 1; i < position.count; i += 2) {
            if (band.getX(i) !== layer) continue;
            const x = position.getX(i), z = position.getZ(i);
            const angle = (Math.atan2(z, -x) + 2 * Math.PI) % (2 * Math.PI);
            if (Math.abs(angle - bearing - offset) >= .044) continue;
            sum += (position.getY(i) - 35) / Math.hypot(x, z);
            count++;
          }
          assert.ok(count > 0);
          return sum / count;
        }
        const opening = slope(.06);
        assert.ok(opening > .095 && opening < .19);
        assert.ok(slope(-.18) > opening + .025);
      }
    }
  } finally {
    mountain.geometry.dispose();
    mountain.material.dispose();
  }
});

test('Sakura Pass keeps a low sunrise over the saddle and three distinct slopes on the climb', () => {
  const course = localArcadeCourse(2), poses = courseDrawing(course);
  const mountain = paintedRidges(false, poses, 'nikko');
  try {
    const { position, band } = mountain.geometry.attributes;
    assert.ok(mountain.geometry.index!.array instanceof Uint16Array);
    const sun = Math.atan2(PASS_SUN.x, PASS_SUN.z);
    const elevation = PASS_SUN.y / Math.hypot(PASS_SUN.x, PASS_SUN.z);
    function slopes(progress: number, direction?: number) {
      const eye = poses.find(p => p.p >= course.finish * progress)!;
      const c = Math.cos(direction ?? eye.heading), s = Math.sin(direction ?? eye.heading);
      const offset = [Infinity, Infinity, Infinity], rise = [0, 0, 0];
      for (let i = 1; i < position.count; i += 2) {
        const x = position.getX(i) - eye.x, z = position.getZ(i) - eye.z;
        const layer = band.getX(i), across = Math.abs(x * c - z * s);
        if (x * s + z * c <= 0 || across >= offset[layer]!) continue;
        offset[layer] = across;
        rise[layer] = (position.getY(i) - eye.y - 2.5) / Math.hypot(x, z);
      }
      assert.ok(rise[0]! > rise[1]! + .01 && rise[1]! > rise[2]! + .01, 'ridge separation at ' + progress);
      return rise[0]!;
    }
    const start = elevation - slopes(0, sun), avenue = elevation - slopes(.422, sun);
    assert.ok(avenue > 0 && avenue < .02 && start > avenue);
    slopes(.68);
    slopes(.95);
  } finally {
    mountain.geometry.dispose();
    mountain.material.dispose();
  }
});

test('the far industrial shore and the working port fit one 16-bit index buffer on both alignments', () => {
  for (const course of [arcadeCourse(1), localArcadeCourse(1)]) {
    const { mesh, x, z, radius } = portSkyline(courseDrawing(course), course.roadRevision);
    try {
      const { position, bay } = mesh.geometry.attributes;
      assert.ok(mesh.geometry.index!.array instanceof Uint16Array);
      assert.ok(mesh.geometry.index!.array.every(i => i < position.count));
      let sheds = 0;
      for (let i = 0; i < position.count; i++) {
        if (bay.getZ(i) < 0) continue;
        assert.ok(Math.hypot(position.getX(i) - x, position.getZ(i) - z) >= radius - 1.01);
        if (bay.getZ(i) >= 1000) sheds++;
      }
      assert.ok(sheds > 0);
    } finally {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
});

test('the quay lines supplied to the water pass through every amber and blue dock lamp on both alignments', () => {
  for (const course of [arcadeCourse(1), localArcadeCourse(1)]) {
    const { mesh, quays } = portSkyline(courseDrawing(course), course.roadRevision);
    try {
      assert.equal(quays.length, 2);
      const { position, light } = mesh.geometry.attributes;
      for (const q of [...quays, basinShore]) {
        const half = Math.hypot(q.z, q.w);
        const lamps: number[] = [];
        for (let i=0; i<position.count; i+=4) {
          if (light.getX(i)<.4 || light.getY(i)<.6) continue;
          // Use just the first of each lens's crossed quads.
          const dx = position.getX(i+1) - position.getX(i);
          const dz = position.getZ(i+1) - position.getZ(i);
          if (Math.abs(dx*q.z + dz*q.w) > .01*half) continue;
          const x = position.getX(i) + dx*.5 - q.x, z = position.getZ(i) + dz*.5 - q.y;
          if (Math.abs(x*q.w - z*q.z) > .01*half) continue;
          const along = half + (x*q.z + z*q.w) / half;
          if (along<0 || along>2*half) continue;
          assert.equal(light.getZ(i) > light.getX(i), Math.round(along)%34 === 12);
          lamps.push(Math.round(along));
        }
        const expected = Array.from({ length: Math.round(2*half/34) }, (_, i) => [4,12,23,29].map(d => 34*i+d));
        assert.deepEqual(lamps, expected.flat());
      }
    } finally {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
});
