import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { lampFinish, tailFinish } from '../src/game/three/period-cars/headlamps';
import { createPeriodCar, tailGlow, type PeriodCarHooks } from '../src/game/three/period-cars/model';
import { bodyTemplate, NO_PART, PART } from '../src/game/three/period-cars/shell';
import { tailOptics } from '../src/game/three/period-cars/tail-lamps';
import { rearLampOptics } from '../src/game/three/real/car-layer';

test('the rear apertures clear their frames and keep the road pass centred on the filaments', () => {
  const material = new THREE.MeshBasicMaterial();
  for (const { id, tailLamps } of Object.values(BODY_SPECS)) for (const pressed of [false, true]) {
    const source = bodyTemplate(id, pressed), body = bodyTemplate(id, pressed, true);
    assert.equal(body.pieces.length, source.pieces.length);
    assert.equal(body.breakage[PART.rearBumper], source.breakage[PART.rearBumper]);
    const meshes = body.pieces.map(({ geometry }) => new THREE.Mesh(geometry, material));
    const shoot = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, y, -3), new THREE.Vector3(0, 0, 1))
      .intersectObjects(meshes, false)[0]!;
    const box = new THREE.Box2(), point = new THREE.Vector2();
    let faces = 0;
    for (const [index, piece] of body.pieces.entries()) {
      if (piece.part !== NO_PART || !['tail', 'reverse', 'amber'].includes(piece.material)) continue;
      assert.equal(piece.geometry.groups.length, 0);
      assert.ok(source.pieces[index].geometry.getAttribute('uv').array.every(n => n >= 0), id);
      const { position, uv, normal } = piece.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i);
        if (piece.material === 'tail') box.expandByPoint(point.set(Math.abs(x), y));
        assert.ok(uv.getX(i) < -1.5 && normal.getZ(i) < 0, id);
        if (uv.getY(i) !== .5 || uv.getX(i) % 2 !== -.5) continue;
        const centre = shoot(x, y);
        const label: string = id + ' ' + piece.material;
        assert.equal(centre.object.uuid, meshes[index].uuid, label);
        const h = piece.geometry.boundingBox!.getSize(new THREE.Vector3()).y;
        for (const dir of [-1, 1]) {
          const rim = shoot(x, y + h * .41 * dir);
          assert.equal(rim.object.uuid, centre.object.uuid, label);
          assert.ok(rim.point.z - centre.point.z > .0004, label + ' crown');
        }
        faces++;
      }
    }
    assert.equal(faces, tailLamps.kind === 'band' ? 8 : 6, id);
    const optics = rearLampOptics(tailLamps.kind, false);
    for (const u of [optics.x, optics.y]) for (const side of [-1, 1]) {
      const x = THREE.MathUtils.lerp(box.min.x, box.max.x, u);
      const y = THREE.MathUtils.lerp(box.min.y, box.max.y, optics.z);
      const hit = shoot(x * side, y);
      assert.equal(body.pieces[meshes.findIndex(mesh => mesh === hit.object)].material, 'tail', id);
      assert.ok(Math.abs(hit.uv!.x % 2 + .5) < .02 && Math.abs(hit.uv!.y - .5) < .02, id);
    }
  }
  material.dispose();
});

test('stop lamps follow smoked, brake, fade and damage settings while rear indicators share the front draw', () => {
  for (const tails of ['stock', 'smoked'] as const) {
    const build = { ...stockBuild(0, 'hibari'), tails };
    const coatings: THREE.MeshStandardMaterial[] = [], fades: { value: number }[] = [];
    const hooks: PeriodCarHooks = {
      night: () => () => {},
      dissolve(material, opacity, finish) {
        if (finish === tailFinish) { coatings.push(material as THREE.MeshStandardMaterial); fades.push(opacity); }
      },
    };
    const parked = createPeriodCar('hibari', build, {}, { ...hooks, parked: true });
    assert.equal(coatings.length, 0);
    const model = createPeriodCar('hibari', build, {}, hooks);
    assert.deepEqual(coatings.map(m => m.name), ['LampCovers', 'Reverse']);
    assert.equal(coatings[0].color.r < .12, tails === 'smoked');
    const [running, brake] = tailGlow(build);
    assert.equal(coatings[0].emissiveIntensity, running);
    model.animate(0, 0, true, false, 1);
    assert.equal(coatings[0].emissiveIntensity, brake);
    assert.equal(coatings[1].emissiveIntensity, .05);
    model.setOpacity(.42);
    assert.ok(fades.every(f => f.value === .42));
    model.setDamage!(1 << PART.rearBumper);
    assert.ok(model.group.getObjectByName('hibari tail')!.visible);
    model.dispose?.();
    parked.dispose?.();
  }
  for (const finish of [lampFinish, tailFinish]) {
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    finish.compile(shader);
    assert.ok(shader.fragmentShader.includes(tailOptics));
    assert.equal(shader.fragmentShader.match(/sampler/g)?.length, THREE.ShaderLib.physical.fragmentShader.match(/sampler/g)?.length);
  }
});
