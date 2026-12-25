import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fitGlazing, illustratedPart, paintEnamel } from '../src/game/three/real/car-enamel';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { handwheelColumn } from '../src/game/three/period-cars/handwheel';
import { bodyTemplate } from '../src/game/three/period-cars/shell';
import { createPeriodCar, STANCE } from '../src/game/three/period-cars/model';
import { wheelExposure } from '../src/game/three/real/wheel-exposure';
import { brakeFinish, discFinish, garageRimFinish, wheelFinish } from '../src/game/three/real/car-wheels';
import { GARAGE_FOV, INSPECTION_ARC, inspectPart, inspectionShots, inspectionSteering } from '../src/ui/car-inspection';
import { createGarageStudio, fitStudioWater } from '../src/ui/garage-studio';

const hooks = { night: () => () => {}, dissolve: () => {} };

test('Dash looks through the fitted rim, turns the rack and resets the close-up lens on every body', () => {
  const picture = getPicture(), camera = new THREE.PerspectiveCamera(GARAGE_FOV, 1.6, .1, 60);
  try {
    setPicture('real');
    for (const { id } of Object.values(BODY_SPECS)) {
      const build = { ...stockBuild(0,id), stance: 'oni' } as const;
      const model = createPeriodCar(id,build,{},hooks);
      try {
        const views = inspectionShots(build,model.group);
        const rim = model.group.getObjectByName('SteeringWheel') as THREE.Mesh;
        const panel = model.group.getObjectByName('SORA instrument panel') as THREE.Mesh;
        const front = model.group.getObjectByName('WheelFrontR')!;
        const lining = model.group.getObjectByName(id + ' interior') as THREE.Mesh;
        const parked = bodyTemplate(id,true);
        assert.ok(lining.geometry.getAttribute('color'));
        assert.equal(parked.pieces.find(p => p.material === 'interior')!.geometry.getAttribute('color'),undefined);
        const { hub } = handwheelColumn(parked.frame);
        for (const turn of [INSPECTION_ARC, -INSPECTION_ARC, 0]) {
          inspectPart(camera,views.dash,turn);
          camera.updateMatrixWorld();
          model.animate(0,inspectionSteering(turn),false,false,1);
          model.group.updateMatrixWorld();
          assert.equal(front.rotation.y,inspectionSteering(turn));
          assert.ok(rim.quaternion.angleTo(new THREE.Quaternion()) > 0 === (turn !== 0));
          assert.ok(hub.clone().applyMatrix4(rim.matrix).distanceTo(hub) < 1e-6);
          const point = new THREE.Vector3(), position = rim.geometry.getAttribute('position');
          for (let i = 0; i < position.count; ++i) {
            point.fromBufferAttribute(position,i).applyMatrix4(rim.matrixWorld).project(camera);
            assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z)) < 1, id);
          }
        }
        for (const offset of [-.063,.063]) {
          const gauge = hub.clone().add(new THREE.Vector3(offset,.056 + STANCE.oni.drop,.143));
          const ray = new THREE.Raycaster(camera.position,gauge.sub(camera.position).normalize());
          const hit = ray.intersectObjects([rim,panel,lining],false)[0]!;
          assert.equal(hit.object.uuid,panel.uuid,id);
          assert.ok(panel.geometry.getAttribute('_dial').getX(hit.face!.a) > 0, id);
        }
        inspectPart(camera,views.hub,0);
        assert.equal(camera.fov,GARAGE_FOV);
      } finally { model.dispose?.(); }
    }
    for (const mode of ['real','clean','pixel'] as const) {
      setPicture(mode);
      const car = createPeriodCar('raimei',stockBuild(0,'raimei'),{}, { ...hooks, parked: mode === 'real' });
      try {
        assert.equal(car.group.getObjectByName('SteeringWheel'),undefined);
        assert.equal(car.group.getObjectByName('SORA instrument panel'),undefined);
      } finally { car.dispose?.(); }
    }
  } finally { setPicture(picture); }
});

test('the coupe instrument cover stays clear under the darkest garage window film and wet finish', () => {
  const material = new THREE.MeshStandardMaterial({ name: 'Windows', opacity: .86, transparent: true });
  fitGlazing(material);
  const film = material.blendAlpha;
  material.onBeforeCompile = shader => illustratedPart('glass').compile(shader);
  const car = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  car.add(mesh);
  fitStudioWater(car,{ value: 1 },{ value: new THREE.Color() });
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
  assert.equal(material.blendSrc,THREE.SrcAlphaFactor);
  assert.equal(shader.uniforms.studioFilm!.value,film);
  assert.ok(shader.fragmentShader.includes('outside ? studioFilm : .055'));
  assert.ok(shader.fragmentShader.includes('outside && studioWet'));
  material.dispose(); mesh.geometry.dispose();
});

test('Hood keeps the complete fitted bonnet transfer in frame through a drag and a stance change', () => {
  const camera = new THREE.PerspectiveCamera(24, 1.6, .1, 60);
  const emblem = new THREE.Texture();
  for (const { id } of Object.values(BODY_SPECS)) for (const stance of ['stock', 'oni'] as const) {
    const build = { ...stockBuild(0, id), stance };
    const car = createPeriodCar(id, build, { emblem }, hooks);
    try {
      car.group.updateMatrixWorld();
      const shot = inspectionShots(build, car.group).hood;
      const bonnet = car.group.getObjectsByProperty('name', 'SORA emblem decal')
        .find(patch => patch.userData.part === 4) as THREE.Mesh;
      const position = bonnet.geometry.getAttribute('position');
      assert.ok(position.count > 0);
      for (const turn of [-INSPECTION_ARC, 0, INSPECTION_ARC]) {
        inspectPart(camera, shot, turn);
        camera.updateMatrixWorld();
        const point = new THREE.Vector3();
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(bonnet.matrixWorld).project(camera);
          assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) < 1, id + ' at ' + turn);
        }
      }
    } finally { car.dispose?.(); }
  }
  emblem.dispose();
});

test('the studio coats only exterior materials, using its own water and keeping the existing finishes', () => {
  const previous = getPicture();
  const map = new THREE.Texture();
  try {
    setPicture('real');
    const car = createPeriodCar('raimei', stockBuild(0, 'raimei'), { emblem: map, flag: map }, {
      ...hooks,
      dissolve(material, opacity, finish) {
        material.onBeforeCompile = shader => {
          shader.uniforms.soraAssetOpacity = opacity;
          finish?.compile(shader);
          if (material.name === 'Primary') paintEnamel(shader);
        };
      },
    });
    try {
      const wet = { value: 0 }, light = { value: new THREE.Color() };
      fitStudioWater(car.group, wet, light);
      const seen = new Set<THREE.Material>();
      car.group.traverse(mesh => {
        if (!(mesh instanceof THREE.Mesh) || seen.has(mesh.material)) return;
        const m: THREE.Material = mesh.material;
        seen.add(m);
        const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
        m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
        if (['Interior', 'Brake_Disc', 'BrakeCaliper'].includes(m.name)) {
          assert.equal(shader.uniforms.studioWet, undefined);
        }
        if (['Primary','Windows','RimMaterial','SORA wheel trim','SORA enamel pins','LampCovers'].includes(m.name)
          || mesh.name === 'SORA emblem decal' || mesh.name === 'SORA flag decal') {
          assert.equal(shader.uniforms.studioWet, wet, m.name);
          assert.equal(shader.uniforms.studioLight, light);
          assert.notEqual(shader.uniforms.soraWet, wet);
          assert.ok(shader.uniforms.soraAssetOpacity);
          assert.equal(shader.fragmentShader.split('vec3 rainBead(').length, 2);
          assert.equal(shader.fragmentShader.split('vec3 studioBead =').length, 2);
          if (shader.uniforms.wheelWater) assert.equal(shader.uniforms.wheelWater, wet);
        }
      });
      assert.ok(seen.size > 10);
    } finally { car.dispose?.(); }
  } finally { setPicture(previous); map.dispose(); }
});

test('Seat keeps the embroidered face in frame through the whole inspection arc on lowered cars', () => {
  const picture = getPicture(), camera = new THREE.PerspectiveCamera(24, 1.6, .1, 60);
  try {
    setPicture('real');
    for (const { id, seat: [driverX, base, z] } of Object.values(BODY_SPECS)) {
      const build = { ...stockBuild(0, id), stance: 'oni' } as const;
      const car = createPeriodCar(id, build, {}, hooks);
      try {
        car.group.updateMatrixWorld();
        const shot = inspectionShots(build, car.group).seat;
        const seats = car.group.getObjectByName(id + ' seat') as THREE.Mesh;
        for (const turn of [-INSPECTION_ARC, 0, INSPECTION_ARC]) {
          inspectPart(camera, shot, turn);
          camera.updateMatrixWorld();
          for (const dx of [-.049, 0, .049]) for (const dy of [-.049, .049]) {
            const centre = new THREE.Vector3(-driverX + dx, base + .661 + dy, z);
            const ray = new THREE.Raycaster(seats.localToWorld(centre), new THREE.Vector3(0, 0, -1));
            const hit = ray.intersectObject(seats)[0]!;
            assert.equal(seats.geometry.getAttribute('_seat').getY(hit.face!.a), 3, id);
            const p = hit.point.project(camera);
            assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1, id + ' at ' + turn);
          }
        }
      } finally { car.dispose?.(); }
    }
  } finally { setPicture(picture); }
});

test('the turntable mirror aligns with the tyres and restores the main pass even if drawing fails', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1.6, .1, 60);
  camera.position.set(-2, 2, 7);
  camera.lookAt(0, .45, 0);
  camera.updateMatrixWorld();
  const main = new THREE.WebGLRenderTarget(32, 32);
  let target = main, passes = 0;
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (next: THREE.WebGLRenderTarget) => { target = next; },
    clear() {},
    render(_: THREE.Scene, mirror: THREE.PerspectiveCamera) {
      passes++;
      assert.notEqual(target, main);
      assert.equal(studio.stage.visible, false);
      mirror.updateMatrixWorld();
      const contact = new THREE.Vector3(.7, 0, 1.15);
      const actual = contact.clone().project(mirror);
      const expected = contact.project(camera);
      assert.ok(Math.abs(actual.x - expected.x) < 1e-6 && Math.abs(actual.y + expected.y) < 1e-6);
      if (passes === 2) throw new Error('interrupted');
    },
  } as unknown as THREE.WebGLRenderer;
  const studio = createGarageStudio(renderer, scene);
  studio.reflect(camera, false);
  assert.equal(passes, 0);
  studio.reflect(camera, true);
  assert.equal(passes, 1);
  assert.throws(() => studio.reflect(camera, true), /interrupted/);
  assert.equal(studio.stage.visible, true);
  assert.equal(target, main);
});

test('inspection frames the fitted wheel and keeps its enamel in view across the drag arc', () => {
  const camera = new THREE.PerspectiveCamera(24, 1.6, .1, 60);
  for (const { id } of Object.values(BODY_SPECS)) {
    const build = { ...stockBuild(0, id), stance: 'oni', fenders: 'flares' } as const;
    const model = createPeriodCar(id, build, {}, hooks);
    try {
      model.group.updateMatrixWorld();
      const shots = inspectionShots(build, model.group);
      const wheel = model.group.getObjectByName('WheelFrontR')!;
      const tyre = wheel.getObjectByName('Wheel tyre') as THREE.Mesh;
      const cap = wheel.getObjectByName('Wheel wheelTrim') as THREE.Mesh;
      const uv = cap.geometry.getAttribute('uv');
      for (const turn of [-INSPECTION_ARC, 0, INSPECTION_ARC]) {
        for (const [shot, mesh] of [[shots.hub, cap], [shots.wheel, tyre]] as const) {
          inspectPart(camera, shot, turn);
          camera.updateMatrixWorld();
          const point = new THREE.Vector3(), positions = mesh.geometry.getAttribute('position');
          for (let i = 0; i < positions.count; i++) {
            if (mesh === cap && uv.getX(i) === 0) continue;
            point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).project(camera);
            assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) < 1,
              `${id} ${mesh.name} at ${turn}, projected to ${point.toArray()}`);
          }
        }
      }
    } finally { model.dispose?.(); }
  }
});

test('Real wheels sweep about their own steered axle and stop on hold or seek', () => {
  const picture = getPicture();
  try {
    setPicture('real');
    for (const { id, wheels } of Object.values(BODY_SPECS)) {
      const build = { ...stockBuild(0, id), fenders: 'flares', stance: 'low' } as const;
      const finishes = new Map<string, unknown>();
      const model = createPeriodCar(id, build, {}, {
        ...hooks, dissolve(material, _, finish) { finishes.set(material.name, finish); },
      });
      const parked = createPeriodCar(id, build, {}, { ...hooks, parked: true });
      try {
        assert.equal(wheelExposure(parked.group), undefined);
        const exposure = wheelExposure(model.group)!;
        const sweep = new THREE.Vector3(), hubs = new THREE.Vector4();
        const front = model.group.getObjectByName('WheelFrontR')!.position;
        assert.equal(finishes.get('TireMaterial'), wheelFinish);
        assert.equal(finishes.get('SORA wheel trim'), garageRimFinish);
        assert.equal(finishes.get('Brake_Disc'), discFinish);
        assert.equal(finishes.get('BrakeCaliper'), brakeFinish);
        for (const [time, rolling] of [[0,false],[1/60,true],[1/60,false],[0,false]] as const) {
          model.animate(20, .27, false, false, time);
          exposure.feed(sweep, hubs, .004);
          assert.deepEqual(hubs.toArray(), [Math.abs(front.x), wheels.radius, wheels.front, wheels.rear]);
          assert.equal(sweep.y, .27);
          assert.equal(sweep.z, STANCE.low.camber);
          assert.ok(Math.abs(sweep.x - (rolling ? .08/wheels.radius : 0)) < .00001);
        }
      } finally { model.dispose?.(); parked.dispose?.(); }
    }
  } finally { setPicture(picture); }
});
