import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { kitPieces } from '../src/game/three/period-cars/kit';
import { createPeriodCar, type PeriodCarHooks } from '../src/game/three/period-cars/model';
import { bodyTemplate, PART } from '../src/game/three/period-cars/shell';
import { enamelLight } from '../src/game/three/real/car-enamel';
import { inspectionShots, inspectPart, INSPECTION_ARC, lampBounds } from '../src/ui/car-inspection';
import { studioLamps } from '../src/ui/garage-lamps';
import { fitStudioWater } from '../src/ui/garage-studio';

const hooks: PeriodCarHooks = {
  night: () => () => {},
  dissolve(material, _, finish) {
    if (finish) material.onBeforeCompile = shader => finish.compile(shader);
  },
};

test('lamp close-ups follow both lowered and raised cars, excluding the accessory lights', () => {
  const previous = getPicture(), camera = new THREE.PerspectiveCamera(24,1.6,.1,60);
  try {
    setPicture('real');
    for (const { id } of Object.values(BODY_SPECS)) for (const stance of ['oni','rally'] as const) {
      const build = { ...stockBuild(0,id), stance, lamps: 'rally', tails: 'smoked', headlights: 'yellow' } as const;
      const model = createPeriodCar(id,build,{},hooks);
      try {
        const car = model.group;
        car.rotation.y = 1.18;
        const boxes = lampBounds(car);
        const shots = inspectionShots(build,car,boxes), rig = studioLamps();
        rig.fit(build,boxes);
        const { studioHead, studioStop, studioTint, studioBulb } = rig.uniforms;
        assert.ok(studioTint.value < 1 && studioBulb.value.b < .2);
        assert.ok(studioHead.value.x > boxes.front.min.x && studioHead.value.x < boxes.front.max.x);
        assert.ok(studioStop.value.x > boxes.rear.min.x && studioStop.value.x < boxes.rear.max.x);
        assert.equal(studioHead.value.z,boxes.front.max.z);
        assert.equal(studioStop.value.z,boxes.rear.min.z);
        car.rotation.y = 0;
        car.updateMatrixWorld();
        for (const name of ['head','tail']) {
          const front = name === 'head', part = front ? shots.lamp : shots.tail;
          for (const turn of [-INSPECTION_ARC,0,INSPECTION_ARC]) {
            inspectPart(camera,part,turn);
            camera.updateMatrixWorld();
            for (const child of car.getObjectsByProperty('name',id+' '+name)) {
              const mesh = child as THREE.Mesh;
              const positions = mesh.geometry.getAttribute('position');
              for (let i = 0; i < positions.count; i++) {
                const p = new THREE.Vector3().fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
                if (front !== (p.x < 0)) continue;
                p.project(camera);
                assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z)) < 1, id+' '+name+' '+turn+' '+p.toArray());
              }
            }
          }
        }
      } finally { model.dispose!(); }
    }
  } finally { setPicture(previous); }
});

test('rally and fog glass are domed and cached separately from parked and lightweight lamps', () => {
  const previous = getPicture(), id = 'raimei', { frame } = bodyTemplate(id,true,true);
  try {
    for (const lamps of ['rally','fog'] as const) {
      const build = { ...stockBuild(0,id), lamps };
      const glass = (parked = false) => kitPieces(id,frame,build,{ parked }).find(piece =>
        piece.part === PART.frontBumper && piece.material === (lamps === 'rally' ? 'head' : 'amber'))!.geometry;
      setPicture('real');
      const lens = glass(), uv = lens.getAttribute('uv'), normal = lens.getAttribute('normal');
      assert.ok(uv.array.every((n,i) => i % 2 || n > 1.5));
      assert.ok(normal.array.some((n,i) => i % 3 === 2 && n > .9 && n < .99));
      const simple = glass(true);
      assert.ok(simple.getAttribute('uv').array.every(n => n <= 1));
      setPicture('clean');
      assert.equal(glass(),simple);
      setPicture('real');
      assert.equal(glass(),lens);
    }
  } finally { setPicture(previous); }
});

test('the lowered car keeps both low fog lamps in the front view through the full orbit', () => {
  const previous = getPicture(), camera = new THREE.PerspectiveCamera(24,1.6,.1,60);
  const build = { ...stockBuild(0,'kakeru'), stance: 'oni', lamps: 'fog' } as const;
  try {
    setPicture('real');
    const model = createPeriodCar('kakeru',build,{},hooks);
    try {
      const { front } = inspectionShots(build,model.group);
      const mesh = model.group.getObjectByName('Kit amber') as THREE.Mesh;
      const pos = mesh.geometry.getAttribute('position'), p = new THREE.Vector3();
      for (const turn of [-INSPECTION_ARC,0,INSPECTION_ARC]) {
        inspectPart(camera,front,turn);
        camera.updateMatrixWorld();
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).project(camera);
          assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y)) < .97);
        }
      }
    } finally { model.dispose!(); }
  } finally { setPicture(previous); }
});

test('the display car controls its own lamps while race and stock optics stay independent', () => {
  const previous = getPicture();
  try {
    for (const mode of ['real','clean','pixel'] as const) {
      setPicture(mode);
      const model = createPeriodCar('kakeru',stockBuild(0,'kakeru'),{},hooks);
      try {
        const rig = studioLamps(), car = model.group;
        rig.fit(stockBuild(0,'kakeru'),lampBounds(car));
        rig.uniforms.studioLamp.value.y = 1;
        if (mode === 'real') fitStudioWater(car,{value:1},{value:new THREE.Color()},rig.uniforms);
        for (const kind of ['head','tail','reverse','amber']) {
          const glass = car.getObjectByName('kakeru '+kind) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshPhysicalMaterial>;
          const shader = { ...THREE.ShaderLib.physical, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
          glass.material.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
          assert.equal(shader.uniforms.soraLampLight,mode === 'real' ? rig.uniforms.studioLamp : enamelLight);
          assert.equal(shader.fragmentShader.includes('vec2 slope ='),mode === 'real');
          if (mode === 'real') assert.equal(shader.uniforms.studioBrake,rig.uniforms.studioBrake);
        }
      } finally { model.dispose!(); }
    }
  } finally { setPicture(previous); }
});

test('the front panel opens into a recessed throat with separate ribs and backing', () => {
  const material = new THREE.MeshBasicMaterial();
  for (const spec of Object.values(BODY_SPECS)) {
    const { id, nose, head, grille } = spec;
    const shell = bodyTemplate(id,true,true);
    const meshes = shell.pieces.map(piece => new THREE.Mesh(piece.geometry,material));
    const ray = new THREE.Raycaster(new THREE.Vector3(0,0,3),new THREE.Vector3(0,0,-1));
    const y = head.kind === 'popup' ? spec.bumpers.front[1] + .022 : (grille.y[0]+grille.y[1])/2;
    const hits = new Set<string>();
    for (let i=0;i<24;i++) {
      ray.ray.origin.set(.074 + i*.004,y + .007*(i%3-1),3);
      const hit = ray.intersectObjects(meshes,false)[0]!;
      const piece = shell.pieces[meshes.indexOf(hit.object as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>)]!;
      if (hit.point.z < nose - .032) hits.add('back');
      if (hit.point.z > nose - .026 && ['chrome','trim'].includes(piece.material)) hits.add('rib');
    }
    assert.deepEqual(hits,new Set(['back','rib']),id);
    for (const side of [PART.headLeft,PART.headRight]) {
      const trim = shell.pieces.find(p => p.part === side && p.material === 'trim')!;
      const uv = trim.geometry.getAttribute('uv');
      assert.ok(uv.array.some(n => n > 1.5),id+' has the fitted adjusters');
    }
  }
  material.dispose();
});
