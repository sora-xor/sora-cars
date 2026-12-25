import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { createPeriodCar, type PeriodCarHooks } from '../src/game/three/period-cars/model';
import { PART_COUNT } from '../src/game/three/period-cars/shell';
import { fittingsFinish } from '../src/game/three/real/car-fittings';

const plates = { plate: new THREE.Texture() };
const race = { ...plates, flag: new THREE.Texture(), emblem: new THREE.Texture(), wordmark: new THREE.Texture() };
const badgeName = 'SORA nose and tail badges';
const hooks = { dissolve: () => {}, night: () => () => {} };

test('enamel pins share a static draw and leave the parked models unchanged', () => {
  for (const { id } of Object.values(BODY_SPECS)) {
    const build = stockBuild(0, id);
    const parked = createPeriodCar(id, build, plates, { ...hooks, parked: true });
    const first = createPeriodCar(id, build, race, hooks);
    const second = createPeriodCar(id, build, {}, hooks);
    assert.equal(parked.group.getObjectByName(badgeName), undefined);
    const a = first.group.getObjectByName(badgeName) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const b = second.group.getObjectByName(badgeName) as typeof a;
    assert.equal(a.parent?.name, 'Body');
    assert.equal(a.geometry, b.geometry);
    assert.notEqual(a.material, b.material);
    assert.equal(a.material.map, b.material.map);
    assert.ok(a.geometry.index && a.geometry.index.count < 3000);
    assert.equal(a.geometry.groups.length, 0);
    assert.equal(a.geometry.getAttribute('_finish').count, a.geometry.getAttribute('position').count);
    first.setDamage!((1 << PART_COUNT) - 1);
    assert.ok(a.visible, 'both end panels stay on the fixed shell');
    let disposed = false;
    a.material.addEventListener('dispose', () => { disposed = true; });
    first.dispose?.();
    assert.ok(disposed);
    second.dispose?.();
    parked.dispose?.();
  }
});

test('the grille, auxiliary lamps, plate, lettering and kit leave both enamel faces unobstructed', () => {
  const previous = getPicture();
  try {
    for (const picture of ['pixel', 'clean', 'real'] as const) {
      setPicture(picture);
      for (const { id, nose, tail, tailLamps, bumpers } of Object.values(BODY_SPECS)) {
        const stock = stockBuild(0, id);
        const build = picture === 'pixel' ? stock : picture === 'clean'
          ? { ...stock, front: 'lip', lamps: 'fog', spoiler: 'ducktail' } as const
          : { ...stock, front: 'deppa', lamps: 'rally', spoiler: 'wing', exhaust: 'takeyari', bonnet: 'vents' } as const;
        const label = `${picture} ${id}`;
        const fades: { value: number }[] = [];
        const dissolve: PeriodCarHooks['dissolve'] = (material, opacity, extra) => {
          if (material.name !== 'SORA enamel pins') return;
          assert.equal(extra, picture === 'real' ? fittingsFinish : undefined);
          fades.push(opacity);
        };
        const car = createPeriodCar(id, build, race, { ...hooks, dissolve });
        car.setOpacity(.35);
        assert.deepEqual(fades, [{ value: .35 }]);
        car.group.updateMatrixWorld(true);
        const body = car.group.getObjectByName('Body')!;
        const pins = body.getObjectByName(badgeName) as THREE.Mesh;
        const p = pins.geometry.getAttribute('position'), uv = pins.geometry.getAttribute('uv');
        for (const sign of [-1, 1]) {
          const face = new THREE.Box3();
          for (let i = 0; i < p.count; i++) {
            if (p.getZ(i) * sign > 0 && uv.getX(i) > 0) face.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
          }
          const centre = face.getCenter(new THREE.Vector3()), r = face.max.y - centre.y;
          assert.ok(r > .022 && r < .05, label);
          const standOff = sign * (centre.z - (sign > 0 ? nose : tail));
          assert.ok(standOff > .003 && standOff < .021, label);
          if (sign < 0) {
            assert.ok(face.min.x > .236 && face.max.x < .4, `${label} beside the plate and opposite the script`);
            assert.ok(face.min.y > bumpers.rear[1]);
            assert.ok(tailLamps.kind === 'blocks' || face.max.y < tailLamps.y[0] - .012);
          }
          // Sample the centre and perimeter against the actual body, including the rally lamp bar.
          for (const [x,y] of [[0,0], [0,.97], [0,-.97], [.97,0], [-.97,0]] as const) {
            const origin = new THREE.Vector3(centre.x + x*r, centre.y + y*r, centre.z + sign*.4);
            const ray = new THREE.Raycaster(body.localToWorld(origin), new THREE.Vector3(0,0,-sign));
            const hit = ray.intersectObject(car.group, true)[0];
            assert.equal(hit?.object.name, badgeName, `${label} ${sign} (${x},${y}) blocked by ${hit?.object.name}`);
            assert.ok(hit!.uv!.x > 0 && hit!.face!.normal.z * sign > .99, label);
          }
        }
        car.dispose?.();
      }
    }
  } finally { setPicture(previous); }
});
