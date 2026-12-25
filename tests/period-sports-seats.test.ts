import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { createPeriodCar, type PeriodCarHooks } from '../src/game/three/period-cars/model';
import { bodyTemplate, NO_PART, PART_COUNT } from '../src/game/three/period-cars/shell';
import { sportsSeats } from '../src/game/three/period-cars/sports-seats';
import { SORA_BADGE_GLSL } from '../src/game/three/real/car-badge';
import { enamelLight, lensLighting } from '../src/game/three/real/car-enamel';

test('the seated driver clears each floor pan without moving the hips or changing the pedal angle', () => {
  for (const { id, sill, seat } of Object.values(BODY_SPECS)) {
    const driver = new THREE.Group(), hips = new THREE.Bone(), ankle = new THREE.Bone();
    hips.name = 'upperleg01R';
    hips.position.set(-.355, .424, .015);
    ankle.name = 'footR';
    ankle.position.set(0, -.179, .65);
    ankle.rotation.x = -.31;
    driver.add(hips); hips.add(ankle);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(.095, .105, .23), new THREE.MeshBasicMaterial());
    ankle.add(shoe);
    const angle = ankle.getWorldQuaternion(new THREE.Quaternion());
    const car = createPeriodCar(id, stockBuild(0, id), {}, { dissolve: () => {}, night: () => () => {} }, driver);
    try {
      car.group.updateMatrixWorld(true);
      const body = car.group.getObjectByName('Body')!;
      assert.ok(new THREE.Box3().setFromObject(shoe).min.y >= sill + body.position.y, id);
      assert.ok(ankle.getWorldQuaternion(new THREE.Quaternion()).angleTo(angle) < .00001, id);
      const hip = body.worldToLocal(hips.getWorldPosition(new THREE.Vector3()));
      assert.ok(Math.abs(hip.y - seat[1] - .064) < .00001, id);
    } finally { car.dispose?.(); shoe.geometry.dispose(); shoe.material.dispose(); }
  }
});

test('both faces of each sports headrest carry the whole stitched disc below the roof and inside the cabin', () => {
  const material = new THREE.MeshStandardMaterial();
  for (const { id, seat: [driverX, base, z] } of Object.values(BODY_SPECS)) {
    const shell = bodyTemplate(id, true), frame = shell.frame;
    const { geometry } = sportsSeats(shell, material, new THREE.Matrix4());
    assert.equal(geometry.groups.length, 0);
    assert.ok(geometry.index && geometry.index.count / 3 < 3600, id);
    const p = geometry.getAttribute('position'), fabric = geometry.getAttribute('_seat');
    for (const attribute of Object.values(geometry.attributes)) {
      assert.equal(attribute.count, p.count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y < base + .33) continue;
      const cabin = frame.cabin(p.getZ(i))!;
      const h = THREE.MathUtils.clamp((y - cabin.base) / (cabin.top - cabin.base), 0, 1);
      const width = THREE.MathUtils.lerp(cabin.baseHalf, cabin.topHalf, h);
      assert.ok(Math.abs(p.getX(i)) < width - .03 && y < cabin.top - .1, id);
    }
    const mesh = new THREE.Mesh(geometry, material);
    for (const seat of [driverX, -driverX]) for (const side of [-1, 1]) {
      for (let j = 0; j <= 12; j++) {
        const x = j === 0 ? 0 : .049 * Math.cos(j * Math.PI / 6);
        const y = j === 0 ? 0 : .049 * Math.sin(j * Math.PI / 6);
        const point = new THREE.Vector3(seat + x, base + .661 + y, z + side * .5);
        const hit = new THREE.Raycaster(point, new THREE.Vector3(0, 0, -side)).intersectObject(mesh)[0]!;
        assert.ok(hit && hit.normal!.z * side > .65, id);
        assert.equal(fabric.getY(hit.face!.a), 3);
        assert.ok(Math.abs(hit.uv!.x - x) < .0001 && Math.abs(hit.uv!.y - y) < .0001, id);
      }
    }
  }
  material.dispose();
});

test('one shared seat draw replaces only the Real race interior and follows its fade and material lifetime', () => {
  const previous = getPicture();
  try {
    setPicture('real');
    const hooks = { dissolve: () => {}, night: () => () => {} };
    for (const { id } of Object.values(BODY_SPECS)) {
      const build = { ...stockBuild(0, id), banner: true };
      const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
      const fades: { value: number }[] = [];
      const dissolve: PeriodCarHooks['dissolve'] = (material, opacity, extra) => {
        if (extra?.key !== 'period-sports-seats-v1') return;
        assert.equal(material.name, 'Interior');
        extra.compile(shader);
        fades.push(opacity);
      };
      const race = createPeriodCar(id, build, {}, { ...hooks, dissolve });
      const another = createPeriodCar(id, build, {}, hooks);
      const parked = createPeriodCar(id, build, {}, { ...hooks, parked: true });
      const seat = (car: typeof race) => car.group.getObjectByName(id + ' seat') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      const a = seat(race), b = seat(another), stock = seat(parked);
      assert.equal(a.geometry, b.geometry);
      assert.notEqual(a.material, b.material);
      assert.equal(stock.geometry, bodyTemplate(id, true).pieces.find(piece => piece.material === 'seat')!.geometry);
      assert.ok(!stock.geometry.hasAttribute('_seat'));
      assert.equal(a.userData.part, NO_PART);
      assert.equal(shader.uniforms.soraCabinFrame!.value, a.parent!.matrixWorld);
      assert.equal(shader.uniforms.layerStreetLights, lensLighting.layerStreetLights);
      assert.equal(shader.uniforms.seatExposure, enamelLight);
      assert.ok(shader.fragmentShader.includes(SORA_BADGE_GLSL));
      race.setDamage!((1 << PART_COUNT) - 1);
      race.setOpacity(.4);
      assert.deepEqual(fades, [{ value: .4 }]);
      race.setOpacity(1);
      assert.ok(a.visible && !a.castShadow && a.receiveShadow);
      let released = false;
      a.material.addEventListener('dispose', () => { released = true; });
      race.dispose!(); another.dispose!(); parked.dispose!();
      assert.ok(released);
    }
    for (const style of ['pixel','clean'] as const) {
      setPicture(style);
      const car = createPeriodCar('raimei', stockBuild(0,'raimei'), {}, hooks);
      assert.ok(!(car.group.getObjectByName('raimei seat') as THREE.Mesh).geometry.hasAttribute('_seat'));
      car.dispose!();
    }
  } finally { setPicture(previous); }
});
