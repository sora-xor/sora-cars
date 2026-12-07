import assert from 'node:assert/strict';
import test from 'node:test';
import type * as THREE from 'three';
import { createRaceGovernor } from '../src/game/three/race-governor.ts';
import type { PixelArtPass } from '../src/game/three/pixel-art/pass.ts';

// The default: no ?governor parameter and no saved choice (its own file, so no other test has set a preference).
Object.assign(globalThis, { window: { location: { search: '' }, localStorage: { getItem: () => null, setItem() {} } } });

test('off by default, the race governor never touches the pass: slow frames, new courses, preparations, sizes, force', () => {
  const calls: string[] = [];
  const options = { sceneSamples: 4, giBounce: 1 };
  let grid = { artWidth: 835 };
  const target = {
    options: () => ({ ...options }),
    configure: (next: object) => { calls.push(`configure ${JSON.stringify(next)}`); },
    setGiFade: (fade: number) => { calls.push(`setGiFade ${fade}`); },
    keepSceneSamples: (samples: readonly number[]) => { calls.push(`keepSceneSamples ${samples.join(',')}`); },
    warmSwitches: () => { calls.push('warmSwitches'); },
    grid: () => grid,
  };
  // Any other member the governor reached for would show up here too.
  const pass = new Proxy(target, {
    get(object, key) {
      if (key !== 'options' && key !== 'grid') calls.push(`get ${String(key)}`);
      return object[key as keyof typeof object];
    },
  }) as unknown as PixelArtPass;
  const race = createRaceGovernor(pass);
  assert.equal(race.enabled, false);
  const courses = [{}, {}, {}], scene = {} as THREE.Scene, camera = {} as THREE.Camera;
  let now = 0;
  for (let i = 0; i < 3000; i++) {
    now += 45; // 22 fps: every window is slow.
    race.begin(now, courses[Math.floor(i / 1000)]!, Math.floor(i / 700), i % 300 < 20);
    if (i % 500 === 0) grid = { artWidth: 835 };
    race.warm(scene, camera);
  }
  race.force(2);
  assert.equal(race.level, 0);
  assert.deepEqual(calls, []);
});
