import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { localArcadeCourse } from '../src/game/drive/setup';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { arcadePeriodScenery, type PeriodCityLayout } from '../src/game/three/period-city/layout';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { StreetTransport, dawnCapture, decodeStreetLight, streetAtlas } from '../src/game/three/real/street-light';

function route(id: number) {
  const drive = localArcadeCourse(id);
  const { street } = illustratedApproach(arcadePeriodScenery(id, drive.roadRevision, drive.periodWidths), id);
  return { course: { length: drive.finish, circuit: false }, street } as PeriodCityLayout;
}

test('each fixed arcade lighting rig selects its own street geometry, excluding the summer and port routes', () => {
  assert.equal(streetAtlas(route(0)), 'hakone');
  assert.equal(streetAtlas(route(2)), 'nikko');
  assert.equal(streetAtlas(route(1)), null);
  const scene = route(2);
  assert.equal(streetAtlas({ ...scene, course: { ...scene.course, storySummer: true } }), null);
  assert.equal(streetAtlas({ ...scene, course: { ...scene.course, length: 5401 } }), null);
  assert.throws(() => decodeStreetLight(new ArrayBuffer(40), 5400));
});

for (const id of [0, 2]) {
  const scene = route(id), name = streetAtlas(scene);
  test(name + ' has linear independent sky, indirect sun and shop transport with continuous page borders', t => {
    const bytes = new Uint8Array(readFileSync('public/assets/lighting/bounce-' + name + '.bin'));
    const map = decodeStreetLight(bytes.buffer, scene.course.length);
    t.after(() => map.dispose());
    assert.equal(map.colorSpace, THREE.NoColorSpace);
    assert.equal(map.generateMipmaps, false);
    assert.equal(map.minFilter, THREE.LinearFilter);
    const { width, height } = map.image;
    const stride = width * 4;
    const maxima = [0, 0, 0];
    let deep = 0, open = 0;
    for (let row = 0; row < height; row++) {
      const first = row * stride;
      if (row >= 64) {
        const prev = (row - 64 + 1) * stride - 8;
        assert.deepEqual(bytes.subarray(first, first + 8), bytes.subarray(prev, prev + 8));
      }
      for (let i = first; i < first + stride; i += 4) if (bytes[i + 3] === 255) {
        for (let k = 0; k < 3; k++) maxima[k] = Math.max(maxima[k], bytes[i + k]);
        if (bytes[i] < 80) deep++;
        if (bytes[i] > 155) open++;
      }
    }
    assert.ok(maxima.every(x => x > 100), 'all three independent light sources have energy');
    assert.ok(deep > 100 && open > 100, 'both shadowed and exposed surfaces are represented');
  });
}

test('releasing a street during loading cancels the fetch and frees a late dawn photograph', async t => {
  let signal: AbortSignal | null | undefined;
  let arrive!: (image: THREE.DataTexture) => void;
  const sky = new THREE.DataTexture();
  const dispose = t.mock.method(sky, 'dispose');
  t.mock.method(globalThis, 'fetch', (_url: string, options: RequestInit) => {
    signal = options.signal;
    return new Promise<Response>((_, reject) => signal?.addEventListener('abort', () => reject(signal?.reason)));
  });
  t.mock.method(HDRLoader.prototype, 'loadAsync', () => new Promise<THREE.DataTexture>(resolve => { arrive = resolve; }));
  const layout = route(2);
  const street = new StreetTransport(layout, 'nikko');
  street.dispose();
  assert.equal(signal?.aborted, true);
  arrive(sky);
  await street.ready;
  assert.equal(dispose.mock.callCount(), 1);
  assert.equal(dawnCapture(layout), null);
  assert.equal(street.map, undefined);
});

test('a missing transport file still permits the sky to load and leaves the analytic fallback active', async t => {
  const sky = new THREE.DataTexture();
  const dispose = t.mock.method(sky, 'dispose');
  const warning = t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  t.mock.method(HDRLoader.prototype, 'loadAsync', async () => sky);
  const layout = route(2);
  const street = new StreetTransport(layout, 'nikko');
  await street.ready;
  assert.equal(warning.mock.callCount(), 1);
  assert.equal(street.map, undefined);
  assert.equal(dawnCapture(layout), sky);
  street.dispose();
  assert.equal(dawnCapture(layout), null);
  assert.equal(dispose.mock.callCount(), 1);
});
