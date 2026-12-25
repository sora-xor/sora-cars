import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CoupeNose } from '../src/game/three/real/car-nose';
import { grillePin, hatchNormal, hatchPin, loadClubPins } from '../src/game/three/real/car-shichipo';

async function bytes(name: string) {
  return new Uint8Array(await readFile(new URL('../public/assets/models/' + name + '.glb', import.meta.url))).buffer;
}

test('the SORA pins share one download and leave the original artwork clear on each panel', async t => {
  const requests: string[] = [];
  const warn = t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(url);
    if (requests.length === 1) return new Response(null, { status: 404 });
    return new Response(await bytes('shichipo/badge'));
  });
  assert.equal(await loadClubPins('/'), undefined);
  assert.equal(warn.mock.callCount(), 1);
  const fleet = await Promise.all(Array.from({ length: 8 }, () => loadClubPins('/')));
  const pins = fleet[0];
  assert.ok(pins && fleet.every(p => p === pins));
  assert.deepEqual(requests, Array(2).fill('/assets/models/shichipo/badge.glb'));

  const original = await decodeModel(await bytes('showa/hatch'));
  const hatch = pins.onHatch(original);
  assert.equal(hatch, pins.onHatch(original));
  const slats = await decodeModel(await bytes('akari/nose'));
  const nose = new CoupeNose(slats), decorated = pins.onNose(nose);
  assert.equal(decorated, pins.onNose(nose));
  const grille = decorated.attached(0, false)!;
  const extra = grille.index!.count - slats.index!.count;
  assert.ok(extra > 0 && hatch.index!.count > original.index!.count);
  assert.ok((extra + hatch.index!.count - original.index!.count) / 3 < 4000);
  const without = 1 << 1;
  assert.deepEqual(decorated.attached(without, false)!.index!.array, nose.attached(without, false)!.index!.array);
  assert.equal(decorated.piece(1, false)!.index!.count - nose.piece(1, false)!.index!.count, extra);
  assert.equal(decorated.attached(14, false), undefined);
  assert.deepEqual(decorated.attached(0, true)!.index!.array, nose.attached(0, true)!.index!.array);

  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  t.after(() => { material.dispose(); original.dispose(); hatch.dispose(); grille.dispose(); slats.dispose(); });
  for (const [part, centre, axis, radius] of [
    [hatch, hatchPin, hatchNormal.clone().normalize(), .0465],
    [decorated.piece(1, false)!, grillePin, new THREE.Vector3(0, 0, 1), .027],
  ] as const) {
    const mesh = new THREE.Mesh(part, material);
    const right = new THREE.Vector3(0, 1, 0).cross(axis).normalize();
    const up = axis.clone().cross(right);
    for (let i = 0; i < 24; i++) {
      const phi = i * Math.PI / 12;
      const sample = (r: number) => {
        const origin = centre.clone().addScaledVector(right, r * Math.cos(phi)).addScaledVector(up, r * Math.sin(phi));
        return new THREE.Raycaster(origin.addScaledVector(axis, .03), axis.clone().negate(), 0, .04)
          .intersectObject(mesh)[0]?.distance;
      };
      // The bright rolled lip stands proud of the surrounding metal.
      const rim = sample(radius - .0007);
      assert.ok(rim && rim < .029 && rim > .028);
      // Preserve the red field and white strokes. Only the grille has a
      // pressed backing, and it must sit behind the printed disc.
      for (const s of [0, .45, .915]) {
        const face = sample(s * radius);
        if (part === hatch) assert.equal(face, undefined);
        else assert.ok(face && face > .0308 && face < .032);
      }
    }
  }
});
