import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { publishedStreetBundle } from './helpers/published-street';
import { setPicture } from '../src/game/three/graphics';
import { TOKYO_1986_STREET } from '../src/game/three/period-city/layout';
import { PeriodSkyline, realCityTowers } from '../src/game/three/period-city/skyline';
import { realCity } from '../src/game/three/real/city';

const { track } = publishedStreetBundle();
const course = { length: track.lengthMm / 1000, circuit: true, poses: track.samples.map(s => ({
  p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000, y: s.elevationMm! / 1000,
  heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000,
})) };
const origin = { lat: track.originE7[1]! / 1e7, lon: track.originE7[0]! / 1e7 };
const name = 'Tokyo offices and side streets';

test('Real Tokyo keeps the far offices in one static batch outside the Palace loop', () => {
  setPicture('real');
  const distant = realCityTowers(course, TOKYO_1986_STREET.realTowers!);
  const skyline = new PeriodSkyline(origin, distant, TOKYO_1986_STREET.lateRooms!);
  const late = realCity.lateRooms;
  let disposedMaterial = false;
  try {
    const offices = skyline.group.getObjectByName(name);
    assert.ok(offices instanceof THREE.Mesh && offices.material instanceof THREE.ShaderMaterial);
    offices.material.addEventListener('dispose', () => { disposedMaterial = true; });
    const g: THREE.BufferGeometry = offices.geometry;
    const { position, ink, bay } = g.attributes;
    assert.ok(g.index!.array instanceof Uint16Array && g.index!.array.every(i => i < position.count));
    for (const stream of [position, ink, bay]) {
      assert.equal(stream.count, position.count);
      assert.ok(stream.array.every(Number.isFinite));
    }
    let midrise = 0, high = 0, trees = 0;
    // Corners and both tree lines clear every road station, including the eastern tip of the moat.
    for (let i = 0; i < position.count; i += 2) {
      const grove = bay.getZ(i) === -3;
      if (!grove && (bay.getZ(i) <= 0 || i % 4)) continue;
      const x = position.getX(i), z = position.getZ(i);
      let inside = false;
      for (let j = 0; j < course.poses.length; j++) {
        const a = course.poses[j], b = course.poses[(j + 1) % course.poses.length];
        if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) inside = !inside;
        assert.ok((a.x - x) ** 2 + (a.z - z) ** 2 > 140 ** 2);
      }
      assert.ok(!inside);
      if (grove) { trees++; continue; }
      if (bay.getY(i+1) < 11) midrise++;
      if (bay.getY(i+1) > 20) high++;
    }
    assert.ok(midrise > high && high > 0 && trees > 0);
    const uniforms = offices.material.uniforms;
    realCity.lateRooms = 1;
    skyline.update(new THREE.Vector3(-330,6,-2200),0);
    assert.deepEqual(uniforms.lateRooms.value.toArray(),TOKYO_1986_STREET.lateRooms);
    const night = uniforms.lampGain.value;
    realCity.lateRooms = 0;
    skyline.update(new THREE.Vector3(540,28,-145),1);
    assert.notDeepEqual(uniforms.lateRooms.value.toArray(),TOKYO_1986_STREET.lateRooms);
    assert.ok(uniforms.lampGain.value < .1 * night);
    assert.equal(offices.geometry, g);
    assert.deepEqual(offices.position.toArray(),[0,0,0]);
  } finally {
    skyline.dispose(); realCity.lateRooms = late; setPicture('pixel');
  }
  assert.ok(disposedMaterial);
});

test('lower office streets appear only in Real Tokyo', () => {
  for (const picture of ['pixel','clean','real'] as const) {
    setPicture(picture);
    const skyline = new PeriodSkyline(picture === 'real' ? null : origin);
    try { assert.equal(skyline.group.getObjectByName(name), undefined); }
    finally { skyline.dispose(); setPicture('pixel'); }
  }
});
