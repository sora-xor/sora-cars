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

test('third pass: every parked kind of the course has a car in the scene from the start, for the shader warm-up', async () => {
  const { ParkedCars, parkedSpots } = await import('../src/game/three/real/parked-cars');
  const lot = (p: number, side: 1 | -1) => ({
    id: `l${p}`, seed: p * 7 + 3, typology: 'parking', district: 'shitamachi', row: 1, side, p, x: p, z: side * 9, yaw: side > 0 ? 0 : Math.PI,
    clearance: 3.4, width: 12, depth: 12, storeys: 0, base: 0, rise: 0, footprint: { x: 0, z: 0, yaw: 0, halfX: 6, halfZ: 6 },
  });
  const layout = { course: { length: 2400, circuit: false, poses: [] }, lots: Array.from({ length: 40 }, (_, i) => lot(i * 60, i % 2 ? 1 : -1)) } as never;
  const parked = new ParkedCars();
  parked.update(layout, 0);
  const kinds = new Set(parkedSpots(layout).map(spot => spot.kind));
  // Fifth pass: every kind's parts are in the batches (in the scene, hidden until a car shows) from the course's start.
  const held = new Set<string>();
  const batches = (parked as unknown as { batches: { mesh: THREE.Object3D; ids: Map<string, number> }[] }).batches;
  for (const batch of batches) {
    let inScene = false;
    batch.mesh.traverseAncestors(ancestor => { inScene ||= ancestor === parked.group; });
    if (inScene) for (const kind of batch.ids.keys()) held.add(kind);
  }
  assert.ok(kinds.size > 3, `kinds ${[...kinds]}`);
  for (const kind of kinds) assert.ok(held.has(kind), `a ${kind} in the scene at the course's start (the first one shows later in the lap)`);
  parked.dispose();
});
