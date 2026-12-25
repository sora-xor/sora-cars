import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { lampFinish } from '../src/game/three/period-cars/headlamps';
import { createPeriodCar, headLamp, STANCE, type PeriodCarHooks } from '../src/game/three/period-cars/model';
import { bodyTemplate, PART } from '../src/game/three/period-cars/shell';
import { enamelLight } from '../src/game/three/real/car-enamel';
import { EXPORT_FRAGMENT } from '../src/game/three/real/car-layer';

test('racing front optics keep their batches and clear the sockets, bonnet and rubbing strip', () => {
  const material = new THREE.MeshBasicMaterial();
  for (const { id, head } of Object.values(BODY_SPECS)) for (const pressed of [false, true]) {
    const source = bodyTemplate(id, pressed), body = bodyTemplate(id, pressed, true);
    assert.equal(body, bodyTemplate(id, pressed, true));
    assert.equal(body.breakage[PART.trunk], source.breakage[PART.trunk]);
    const meshes = body.pieces.map(({ geometry }) => new THREE.Mesh(geometry, material));
    const front = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, y, 3), new THREE.Vector3(0, 0, -1))
      .intersectObjects(meshes, false)[0]!;
    let faces = 0;
    for (const [index, piece] of body.pieces.entries()) {
      const parked = source.pieces[index];
      assert.equal(piece.material, parked.material);
      assert.equal(piece.part, parked.part);
      if (piece.material !== 'head' && !(piece.material === 'amber' && piece.part === PART.frontBumper)) continue;
      assert.equal(piece.geometry.groups.length, 0);
      assert.ok(parked.geometry.getAttribute('uv').array.every(n => n <= 1));
      const { position, uv, normal } = piece.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        assert.ok(uv.getX(i) > 1.5 && normal.getZ(i) > .9, id);
        if (uv.getY(i) !== .5 || uv.getX(i) % 2 !== .5) continue;
        const x = position.getX(i), y = position.getY(i), hit = front(x, y);
        const label: string = `${id} ${piece.material} at ${x}`;
        assert.equal(hit.object.uuid, meshes[index].uuid, label);
        const height = piece.geometry.boundingBox!.getSize(new THREE.Vector3()).y;
        for (const sign of [-1, 1]) {
          const rim = front(x, y + sign * height * .41);
          assert.equal(rim.object.uuid, hit.object.uuid, label);
          assert.ok(hit.point.z - rim.point.z > .001, label + ' convex lens');
        }
        faces++;
      }
    }
    assert.equal(faces, head.kind === 'fixed' ? 4 : 6, id);
  }
  material.dispose();
});

test('the shared lamp finish respects bulb tint, fade, panel damage, parked cars and auxiliary lamps', () => {
  const build = { ...stockBuild(0, 'kakeru'), headlights: 'yellow', lamps: 'rally' } as const;
  const coatings: THREE.MeshStandardMaterial[] = [], fades: { value: number }[] = [];
  const hooks: PeriodCarHooks = {
    night: () => () => {},
    dissolve(material, opacity, finish) {
      if (finish === lampFinish) { coatings.push(material as THREE.MeshStandardMaterial); fades.push(opacity); }
    },
  };
  const parked = createPeriodCar('kakeru', build, {}, { ...hooks, parked: true });
  assert.equal(coatings.length, 0);
  const model = createPeriodCar('kakeru', build, {}, hooks);
  assert.deepEqual(coatings.map(m => m.name), ['LampCovers', 'Indicator']);
  assert.ok(coatings[0].emissive.equals(new THREE.Color(headLamp(build).emissive)));
  const rally = model.group.getObjectByName('Kit head') as THREE.Mesh;
  assert.ok(rally.geometry.getAttribute('uv').array.every(n => n <= 1));
  model.setOpacity(.27);
  assert.ok(fades.every(opacity => opacity.value === .27));
  model.setDamage!(1 << PART.headLeft);
  const broken = model.breakPart!(PART.headLeft)!;
  const lens = broken.object.children.find(child => (child as THREE.Mesh).material === coatings[0]) as THREE.Mesh;
  assert.ok(lens.geometry.getAttribute('uv').array.some(n => n > 1.5));
  assert.ok(rally.visible);
  model.dispose?.();
  parked.dispose?.();
});

test('the optical pass uses mesh UVs and the current exposure, with no extra sampler', () => {
  const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  lampFinish.compile(shader);
  assert.equal(shader.uniforms.soraLampLight, enamelLight);
  assert.ok(shader.vertexShader.includes('soraLampUv = uv'));
  assert.ok(shader.fragmentShader.includes('if (soraLampUv.x > 1.5)'));
  const lamp = shader.fragmentShader.indexOf('lens / exposure');
  assert.ok(lamp > 0 && lamp < shader.fragmentShader.indexOf('#include <tonemapping_fragment>'));
  assert.equal(shader.fragmentShader.match(/sampler/g)?.length, THREE.ShaderLib.physical.fragmentShader.match(/sampler/g)?.length);
});

test('the front pass covers Kakeru’s shorter pop-ups in every stance without changing other models', () => {
  const row = Object.keys(BODY_SPECS).indexOf('kakeru') + 1;
  const { head } = BODY_SPECS.kakeru;
  assert.ok(EXPORT_FRAGMENT.includes(`layerGarnish[id - 1].w == ${row}.`));
  assert.ok(EXPORT_FRAGMENT.includes(`p.z > ${head.z} && abs(p.x) > ${head.x[0]} && abs(p.x) < ${head.x[1]}`));
  assert.ok(EXPORT_FRAGMENT.includes('p.z > 1.62 || abs(p.x) < .31 || kakeruPod'));
  const lamps = bodyTemplate('kakeru', true, true).pieces.filter(piece => piece.material === 'head');
  assert.equal(lamps.length, 2);
  for (const { geometry } of lamps) {
    const { min, max } = geometry.boundingBox!;
    assert.ok(max.z < 1.62 && min.z > head.z!, 'both covers fall behind the generic cutoff');
    for (const x of [min.x, max.x]) assert.ok(Math.abs(x) > head.x[0] && Math.abs(x) < head.x[1]);
    for (const { drop } of Object.values(STANCE)) assert.ok(min.y + drop > .58);
  }
});
