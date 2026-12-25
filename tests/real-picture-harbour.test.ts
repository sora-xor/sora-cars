import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { Harbour, SHIOKAZE, SIDING, decodeFreight } from '../src/game/three/period-city/harbour';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { roadPlantingClear } from '../src/game/three/period-city/planting';

function harbourRoad(revised = true, real = true) {
  const drive = revised ? localArcadeCourse(1) : arcadeCourse(1);
  const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
  const options = illustratedPort(arcadePeriodScenery(1, drive.roadRevision, drive.periodWidths));
  return createPeriodCityLayout(course, { ...options, real, groundHeightAt: () => 0 });
}

test('the working quays are limited to the revised Real waterfront', () => {
  for (const other of [harbourRoad(false), harbourRoad(true, false)]) {
    assert.ok(other.lots.every(l => !l.workingYard && !l.cargoStack));
  }
  const layout = harbourRoad();
  assert.ok(layout.lots.some(l => l.workingYard === 'carrier'));
  assert.ok(layout.lots.some(l => l.workingYard === 'truck'));
  assert.ok(layout.lots.some(l => l.cargoStack));
  for (const lot of layout.lots) if (lot.workingYard) {
    assert.ok(lot.depth >= 14.5 && lot.width >= 27.5);
    assert.ok(layout.street.approaches?.some(a => a.p === lot.p && a.side === lot.side && (a.approach ?? 0) >= 6));
  }
});

test('Blender exports decode, follow the siding and clear the race course', async () => {
  const layout = harbourRoad();
  const loaded = new Set<string>(), disposed = new Set<string>();
  const fleet = new Harbour(layout, async name => {
    const bytes = await readFile(new URL('../public/assets/models/yokohama/' + name + '.glb', import.meta.url));
    const geo = await decodeFreight(new Uint8Array(bytes).buffer);
    assert.ok(!loaded.has(name));
    loaded.add(name);
    geo.addEventListener('dispose', () => disposed.add(name));
    return geo;
  });
  fleet.update(SIDING.p);
  await fleet.ready;
  assert.equal(loaded.size, 6);
  const engine = fleet.group.getObjectByName('switcher')!;
  const vessel = fleet.group.getObjectByName('coaster')!;
  assert.equal(engine.parent!.visible, true);
  assert.equal(vessel.parent!.visible, false);
  const a = poseAt(layout.course, SIDING.p);
  assert.ok(Math.abs(engine.parent!.position.y - a.y - SIDING.rail) < 1e-5);
  fleet.update(SHIOKAZE.p);
  assert.equal(engine.parent!.visible, false);
  assert.equal(vessel.parent!.visible, true);
  fleet.animate(4);
  assert.ok(Math.abs(vessel.position.y) <= .05 && Math.abs(vessel.rotation.x) <= .005);
  fleet.group.updateMatrixWorld(true);
  const seen = new Map<string, THREE.BufferGeometry>();
  const point = new THREE.Vector3(), instance = new THREE.Matrix4();
  let wagons = 0;
  fleet.group.traverse(mesh => {
    if (!(mesh instanceof THREE.InstancedMesh)) return;
    const g = mesh.geometry, p = g.getAttribute('position');
    if (mesh.name === 'wagon') ++wagons;
    if (seen.has(mesh.name)) assert.equal(g, seen.get(mesh.name));
    else {
      seen.set(mesh.name, g);
      for (const attribute of ['color', '_finish', 'normal']) {
        assert.equal(g.getAttribute(attribute).count, p.count);
        assert.ok(g.getAttribute(attribute).array.every(Number.isFinite));
      }
    }
    for (let k = 0; k < mesh.count; ++k) {
      mesh.getMatrixAt(k, instance);
      const box = g.boundingBox!;
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          point.set(x, y, z).applyMatrix4(instance).applyMatrix4(mesh.matrixWorld);
          assert.ok(roadPlantingClear(layout.course, point.x, point.z, 1.5), mesh.name);
        }
      }
    }
  });
  assert.equal(wagons, 3);
  assert.equal(seen.size, 6);
  fleet.dispose();
  assert.deepEqual(disposed, loaded);
  assert.equal(fleet.group.children.length, 0);
});

test('leaving the harbour mid-decode releases every late model', async () => {
  let released = 0;
  const fleet = new Harbour(harbourRoad(), async (_, signal) => {
    await Promise.resolve();
    assert.ok(signal.aborted);
    const geometry = new THREE.BufferGeometry();
    geometry.addEventListener('dispose', () => ++released);
    return geometry;
  });
  fleet.dispose();
  await fleet.ready;
  assert.equal(released, 6);
  assert.equal(fleet.group.children.length, 0);
});
