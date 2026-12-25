import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { addGuardrailRun, PedestrianRails } from '../src/game/three/infrastructure';
import { RailStations } from '../src/game/three/rail-stations';
import { ClubBanners } from '../src/game/three/real/club-banners';

test('reused rail stations match fresh beams, end posts, banners and held pipe batches through seams and seeks', t => {
  const stations = new RailStations(), strip = new THREE.Texture(), geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshStandardMaterial();
  const fixture = () => ({
    beams: new THREE.InstancedMesh(geometry, material, 200),
    posts: new THREE.InstancedMesh(geometry, material, 208),
    scratch: new THREE.Object3D(), banners: new ClubBanners(strip),
    pipes: new PedestrianRails(200, () => {}),
  });
  const retained = fixture(), reference = fixture();
  t.after(() => {
    for (const { beams, posts, banners, pipes } of [retained, reference]) {
      beams.dispose(); posts.dispose(); banners.geometry.dispose(); banners.material.dispose(); banners.dispose();
      pipes.rails.dispose(); pipes.rails.geometry.dispose(); pipes.posts.dispose(); pipes.posts.geometry.dispose(); pipes.material.dispose();
    }
    geometry.dispose(); material.dispose(); strip.dispose();
  });
  function place(model: typeof retained, course: object, start: number, lap: number, refresh: boolean) {
    const { beams, posts, banners, pipes, scratch } = model;
    beams.count = posts.count = banners.count = 0;
    pipes.begin(course, Math.floor(start / 20));
    let built = 0;
    const draw = (index: number, pipe: PedestrianRails['add']) => {
      built++;
      if (index < 0 || index % 9 === 0) return;
      const pose = (i: number) => ({ p: i * 5, x: Math.sin(i / 10), y: i * .1, z: i * 5, width: 6, heading: i * .02 });
      const a = pose(index), b = pose(index + 1);
      for (const side of [-1, 1]) {
        if ((index + side) % 4 === 0) {
          const pa = new THREE.Vector3(a.x, a.y, a.z), pb = new THREE.Vector3(b.x, b.y, b.z);
          pipe(pa, pb, a.heading, index % 11 === 0, index % 3 ? 'nikko' : 'office');
          if (index % 13 === 0) banners.hangPipe(pa, pb, side, index);
        } else {
          addGuardrailRun(beams, posts, scratch, a, b, side, true, null, index % 20 === 0, index % 15 === 0);
          if (index % 12 === 0) banners.hang(scratch.matrix);
        }
      }
    };
    if (model === retained) stations.place({ course, refresh, start, circuitStations: lap, beams, posts, banners, pipes }, draw);
    else for (let k = start; k < start + 98; k++) draw(lap ? ((k % lap) + lap) % lap : k, pipes.add.bind(pipes));
    banners.upload();
    pipes.end();
    const rows = [beams, posts, banners, pipes.rails, pipes.posts].map(mesh => ({
      count: mesh.count, visible: mesh.visible, version: mesh.instanceMatrix.version,
      matrix: mesh.instanceMatrix.array.slice(0, mesh.count * 16), paint: mesh.instanceColor?.array.slice(0, mesh.count * 3),
    }));
    return { built, rows, ink: banners.geometry.getAttribute('clubInk').array.slice(0, banners.count) };
  }
  for (const lap of [0, 240]) {
    const course = {};
    for (const [start, expected] of [[-4, 98], [0, 4], [4, 4], [0, 4], [20, 20], [240, lap ? 20 : 98], [240, 0], [241, 98]] as const) {
      const refresh = start === 241;
      const actual = place(retained, course, start, lap, refresh), fresh = place(reference, course, start, lap, refresh);
      assert.equal(actual.built, expected);
      assert.deepEqual(actual.rows, fresh.rows);
      assert.deepEqual(actual.ink, fresh.ink);
    }
  }
});
