import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';

// Vite's import.meta.env (the asset base) does not exist in node: the car modules read it at load.
registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    if (!url.includes('/src/') || loaded.source == null) return loaded;
    return { ...loaded, source: String(loaded.source).replaceAll('import.meta.env.BASE_URL', '"/"') };
  },
});
const { CarFleet } = await import('../src/game/three/period-cars/fleet');
const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');

test('a disposed world disposes its cars: the fleet\'s stock, built and finished cars, once each', () => {
  const disposed: string[] = [];
  const model = (name: string) => ({ group: new THREE.Group(), dispose: () => { disposed.push(name); } });
  const fleet = new CarFleet(new THREE.Scene(), {} as never);
  const internals = fleet as unknown as { stock: unknown[]; built: Set<unknown>; finished: Map<string, unknown> };
  const stock = [model('stock 0'), model('stock 1')], built = model('built'), finished = model('finished');
  internals.stock = stock; internals.built.add(built); internals.finished.set('2|key', finished);
  fleet.dispose();
  assert.deepEqual(disposed.sort(), ['built', 'finished', 'stock 0', 'stock 1']);
  fleet.dispose();
  assert.equal(disposed.length, 4, 'a second dispose releases nothing again');
  const dispose = world.slice(world.indexOf('  dispose(): void {'), world.indexOf('  renderStreet('));
  for (const step of ['this.carFleet?.dispose();', 'for (const model of this.cars) model.dispose?.();', 'releaseRendererHolds(this.scene);'])
    assert.ok(dispose.indexOf(step) > 0 && dispose.indexOf(step) < dispose.indexOf('this.renderer.dispose();'), step);
});
