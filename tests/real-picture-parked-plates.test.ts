import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';
import { PLATE_INKS } from '../src/game/three/car-plates';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { parkedPlate, PLATE_VARIANTS, plateRegion, type PlateRegion } from '../src/game/three/real/parked-plates';
import { parkedCars, parkedSpots, type ParkedKind } from '../src/game/three/real/parked-spots';

// Vite's asset base does not exist in node (as tests/real-picture-cars-r27e.test.ts).
registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    if (!url.includes('/src/') || loaded.source == null) return loaded;
    return { ...loaded, source: String(loaded.source).replaceAll('import.meta.env.BASE_URL', '"/"') };
  },
});

const KINDS: readonly ParkedKind[] = ['saloon', 'taxi', 'hatch', 'kei', 'coupe', 'keitruck', 'van', 'scooter'];
const REGIONS: readonly PlateRegion[] = ['tokyo', 'yokohama', 'hakone', 'nikko', 'kyoto', 'nara', 'aizu'];

test('each course’s parked cars are registered at its own office, as the office was written in 1986', () => {
  const offices = Object.entries({ 'tokyo-1986': '品川', 'kyoto-1986': '京', 'nara-1986': '奈', 'aizu-wakamatsu-1986': '福島',
    'irohazaka-1986': '栃', 'yokohama-delivery-1986': '横浜' });
  for (const [id, office] of offices) assert.equal(parkedPlate(plateRegion(id), 'saloon', 0).office.split(' ')[0], office);
  assert.deepEqual([0, 1, 2].map(k => parkedPlate(plateRegion(k), 'saloon', 0).office.split(' ')[0]), ['相模', '横浜', '栃']);
});

test('classes have two digits, colours and kana follow the vehicle’s use, and no kind repeats a registration', () => {
  for (const region of REGIONS) {
    const all = new Set<string>();
    for (const kind of KINDS) {
      const seen = new Set<string>();
      for (let k = 0; k < PLATE_VARIANTS; k++) {
        const { office, kana, serial, inks } = parkedPlate(region, kind, k), hire = kind === 'taxi', kei = kind === 'kei' || kind === 'keitruck';
        seen.add(`${office}|${kana}|${serial}`);
        assert.match(serial, /^(\d\d|・\d)-\d\d$/);
        if (kind === 'scooter') { assert.match(office, /[区市町]$/); assert.equal(inks, PLATE_INKS.moped); continue; }
        assert.match(office, kind === 'keitruck' || kind === 'van' ? /^\S+ 4\d$/ : /^\S+ 5\d$/);
        assert.equal(inks, hire ? PLATE_INKS.hire : kei ? PLATE_INKS.kei : PLATE_INKS.private);
        assert.equal('あいうえかきくけこを'.includes(kana), hire, `${kind} ${kana}`);
        assert.ok(!'おしへんわれ'.includes(kana));
      }
      assert.equal(seen.size, PLATE_VARIANTS);
      for (const plate of seen) all.add(plate);
    }
    assert.ok(all.size >= 6 * PLATE_VARIANTS);
  }
});

test('neighbouring cars of a kind wear different plates and a car keeps its own after leaving the view', async () => {
  const { ParkedCars } = await import('../src/game/three/real/parked-cars');
  const layout = createPeriodCityLayout({ length: 900, circuit: false, poses: [0, 900].map(p => ({ p, x: 0, z: p, y: 0, width: 6, heading: 0 })) },
    { districtAt: () => 'town', groundHeightAt: () => 0 });
  const parked = new ParkedCars(() => new Promise(() => {})), spots = parkedSpots(layout);
  parkedCars.viewKnown = false;
  // A plate's place in the sheet, by the car's position.
  const plates = (progress: number) => {
    parked.update(layout, progress, 'kyoto');
    const found = new Map<string, string>(), matrix = new THREE.Matrix4(), at = new THREE.Vector3();
    parked.group.traverse(object => {
      const mesh = object as THREE.BatchedMesh;
      if (!mesh.isBatchedMesh || !mesh.name.includes('LicensePlate')) return;
      const uv = mesh.geometry.getAttribute('uv');
      for (let slot = 0; slot < mesh.instanceCount; slot++) {
        if (!mesh.getVisibleAt(slot)) continue;
        const range = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(slot))!;
        mesh.getMatrixAt(slot, matrix); at.setFromMatrixPosition(matrix);
        const us = Array.from({ length: range.vertexCount }, (_, i) => `${uv.getX(range.vertexStart + i).toFixed(3)},${uv.getY(range.vertexStart + i).toFixed(3)}`);
        // Without a canvas (here) the plates share batches with other parts, so a car may be in two of them.
        const key = `${at.x.toFixed(2)},${at.z.toFixed(2)}`;
        found.set(key, `${found.get(key) ?? ''} ${us.join(' ')}`);
      }
    });
    return found;
  };
  try {
    const kind = (key: string) => spots.find(s => `${s.x.toFixed(2)},${s.z.toFixed(2)}` === key)!.kind;
    const first = plates(200);
    assert.ok(first.size > 2);
    const pairs = new Set([...first].map(([key, uv]) => `${kind(key)} ${uv}`));
    assert.equal(pairs.size, first.size, 'no two shown cars of a kind share a plate');
    plates(700);
    assert.deepEqual(plates(200), first);
  } finally { parked.dispose(); parkedCars.viewKnown = false; }
});
