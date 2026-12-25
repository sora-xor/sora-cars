import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { createPeriodCar } from '../src/game/three/period-cars/model';
import { distantCoupeTyre } from '../src/game/three/period-cars/radial';
import { bodyTemplate } from '../src/game/three/period-cars/shell';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { fitRoadWear, paintEnamel } from '../src/game/three/real/car-enamel';
import { runningGear } from '../src/game/three/real/car-running-gear';
import { CarVisibility } from '../src/game/three/real/car-visibility';
import { TYRE_FOOTPRINT_GLSL, wheelExposure } from '../src/game/three/real/wheel-exposure';

const hooks = { dissolve: () => {}, night: () => () => {} };

test('the distant tyre keeps the radius and vertex paint format, restoring the original on close cuts', async () => {
  const bytes = await readFile(new URL('../public/assets/models/komachi/radial.glb',import.meta.url));
  const source = await decodeModel(new Uint8Array(bytes).buffer);
  const reduced = distantCoupeTyre();
  source.computeBoundingBox();
  assert.ok(Math.abs(source.boundingBox!.max.y - reduced.boundingBox!.max.y) < .001);
  assert.ok(Math.abs(source.boundingBox!.max.x - reduced.boundingBox!.max.x) < .002);
  assert.ok(reduced.index!.count < source.index!.count / 12);
  for (const key of ['position','normal','_finish','color']) {
    assert.equal(reduced.getAttribute(key).itemSize, source.getAttribute(key).itemSize);
  }
  const car = new THREE.Group(), steering = new THREE.Group();
  steering.name = 'WheelFrontL';
  const tyre = new THREE.Mesh(source,new THREE.MeshStandardMaterial({ name:'TireMaterial', vertexColors:true }));
  steering.position.set(.706,.309453,1.238);
  car.add(steering);
  steering.add(tyre);
  car.updateMatrixWorld();
  const visibility = new CarVisibility(car), camera = new THREE.PerspectiveCamera();
  for (const distance of [5,17,3,45]) {
    camera.position.set(0,1,distance);
    camera.updateMatrixWorld();
    visibility.hide(camera,760,1.25,[]);
    assert.equal(tyre.geometry.uuid,distance > 10 ? reduced.uuid : source.uuid);
    visibility.restore();
    assert.equal(tyre.geometry.uuid,source.uuid);
  }
  source.dispose();
  tyre.material.dispose();
});

test('the car camera culls hidden hardware, preserves tyres and restores the cabin on the next cut', () => {
  const previous = getPicture();
  try {
    setPicture('real');
    for (const { id } of Object.values(BODY_SPECS)) {
      const driver = new THREE.Group();
      driver.name = 'DetailedSeatedDriver';
      const model = createPeriodCar(id, stockBuild(0,id), {}, hooks, driver);
      const spare = createPeriodCar(id, stockBuild(1,id), {}, hooks);
      const parked = createPeriodCar(id, stockBuild(0,id), {}, { ...hooks, parked: true });
      try {
        const car = model.group;
        car.position.set(92,7,123);
        car.rotation.set(.11,2.41,.026);
        car.updateMatrixWorld();
        const gear = runningGear(car)!;
        assert.equal(runningGear(parked.group), undefined);
        assert.equal(runningGear(spare.group)!.near, gear.near);
        assert.equal(runningGear(spare.group)!.far, gear.far);
        assert.ok(gear.near.index!.count < 10500 && gear.far.index!.count < 2200);
        assert.ok(gear.near.boundingBox!.min.y > .11 && gear.near.boundingBox!.max.y < .62);
        for (const attr of Object.values(gear.near.attributes)) assert.ok(attr.array.every(Number.isFinite));
        const visible = new CarVisibility(car), camera = new THREE.PerspectiveCamera();
        function capture(x: number, y: number, z: number) {
          camera.position.set(x,y,z).applyMatrix4(car.matrixWorld);
          camera.lookAt(car.position);
          camera.updateMatrixWorld();
          const hidden: THREE.Object3D[] = [];
          visible.hide(camera, 760, 1.25, hidden);
          const names: string[] = [];
          car.traverseVisible(part => names.push(part.name));
          const distant = gear.mesh.geometry === gear.far;
          assert.equal(runningGear(spare.group)!.mesh.geometry, gear.near);
          visible.restore();
          assert.equal(gear.mesh.geometry, gear.near);
          for (const part of hidden) part.visible = true;
          return { distant, names, hidden };
        }
        const chase = capture(0,2,-7);
        assert.equal(chase.names.filter(n => n === 'Wheel tyre').length,4);
        assert.equal(chase.names.filter(n => n === 'Wheel rim').length,0);
        assert.ok(chase.names.includes(driver.name));
        assert.ok(!chase.distant);
        const profile = capture(5,1,0);
        assert.equal(profile.names.filter(n => n === 'Wheel rim').length,2);
        const distant = capture(0,2,-28);
        assert.ok(distant.distant && !distant.names.includes(driver.name));
        assert.ok(distant.names.includes(id + ' glass'));
        assert.ok(distant.hidden.length > 12);
        assert.equal(capture(-.36,.9,.2).hidden.length,0);
        model.setDamage!(2 ** 4);
        assert.equal(capture(0,2,-28).hidden.length,0);
        model.setDamage!(0);
        car.userData.chaseOpacity = .7;
        assert.equal(capture(0,2,-28).hidden.length,0);
        const exposure = wheelExposure(car)!;
        model.animate(29,.14,true,false,12);
        const first = exposure.load.toArray();
        assert.ok(first[0] > .8 && first[1] === 1);
        model.animate(0,.14,true,false,13);
        assert.deepEqual(exposure.load.toArray(), [0,0]);
        model.animate(29,.14,true,false,12);
        assert.deepEqual(exposure.load.toArray(), first);
      } finally { model.dispose?.(); spare.dispose?.(); parked.dispose?.(); }
    }
  } finally { setPicture(previous); }
});

test('each pressed body preserves pane openings and has reproducible wheel-relative paint wear', () => {
  for (const { id, wheels } of Object.values(BODY_SPECS)) {
    const { pieces, frame } = bodyTemplate(id, true, true);
    const glass = pieces.find(piece => piece.material === 'glass')!.geometry;
    const cuts = glass.getAttribute('_pane');
    assert.equal(cuts.count, glass.getAttribute('position').count);
    assert.ok(cuts.array.every(v => v > -.000001 && v < 2));
    let openings = 0;
    for (let i=0; i<glass.index!.count; i+=3) {
      const spans = [0,1,2,3].map(axis => [0,1,2].reduce((sum,j) => sum + cuts.getComponent(glass.index!.getX(i+j),axis)/3,0));
      if (Math.min(...spans) > .045) ++openings;
    }
    assert.ok(openings > 30, id);
    const sample = (slot: number) => {
      const material = new THREE.MeshPhysicalMaterial();
      material.onBeforeCompile = paintEnamel;
      fitRoadWear(material,frame,slot);
      const shader = { ...THREE.ShaderLib.physical, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      material.dispose();
      return shader.uniforms.soraWheelSpray!.value.toArray();
    };
    assert.deepEqual(sample(0).slice(0,3),[wheels.front,wheels.rear,wheels.radius]);
    assert.deepEqual(sample(1), sample(1));
    assert.notEqual(sample(0)[3],sample(1)[3]);
  }
});

test('a spinning tyre widens its loaded patch under braking and never cuts through the plane on a grade', async () => {
  const browser = await launchChromium({ headless:true });
  try {
    const page = await browser.newPage();
    const read = await page.evaluate(source => {
      const canvas = document.createElement('canvas');
      canvas.width = 241; canvas.height = 1;
      const gl = canvas.getContext('webgl2', {antialias:false})!;
      const program = gl.createProgram()!;
      const vertex = source + `
        uniform float camber, phase, axle;
        out vec4 info;
        void main() {
          float x = float(gl_VertexID)-120.;
          float c=cos(phase), s=sin(phase);
          float u=cos(camber), v=sin(camber);
          mat4 roll=mat4(1.,0.,0.,0., 0.,c,s,0., 0.,-s,c,0., 0.,0.,0.,1.);
          mat4 wheel=tyreFrame*mat4(u,v,0.,0., -v,u,0.,0., 0.,0.,1.,0., .72,.3075,axle,1.)*roll;
          vec3 point=vec3(0.,-.3075*cos(x*.0033),.3075*sin(x*.0033))*mat3(roll);
          vec3 n=normalize(point);
          vec3 p=loadedRadial(point,n,wheel);
          float h=dot((wheel*vec4(p,1.)).xyz-tyreFrame[3].xyz,tyreFrame[1].xyz);
          vec3 side=vec3(1.,0.,0.);
          vec3 wall=loadedRadial(vec3(.0975,-.251,0.)*mat3(roll),side,wheel);
          info=vec4(step(h,.00002),step(h,-.00002),100.*(wall.x-.0975),length(n));
          gl_Position=vec4(2.*x/241.,0.,0.,1.);
          gl_PointSize=1.;
        }`;
      for (const stage of [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER]) {
        const sh=gl.createShader(stage)!;
        const fragment='in vec4 info; out vec4 colour; void main(){colour=info;}';
        gl.shaderSource(sh,'#version 300 es\nprecision highp float;\n'+(stage===gl.VERTEX_SHADER?vertex:fragment));
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh)!);
        gl.attachShader(program,sh);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
      gl.useProgram(program);
      return [[1,0],[1,1],[-1,1],[1,0,2.1,0,.16],[-1,0,-.8,.2,-.12]].map(([axle,brake,roll=0,camber=0,grade=0]) => {
        const c=Math.cos(grade),s=Math.sin(grade);
        const at=gl.getUniformLocation.bind(gl,program);
        gl.uniformMatrix4fv(at('tyreFrame'),false,[1,0,0,0, 0,c,s,0, 0,-s,c,0, 3,5,-15,1]);
        gl.uniform2f(at('tyreLoad'),0,brake);
        gl.uniform1f(at('phase'),roll);
        gl.uniform1f(at('camber'),camber);
        gl.uniform1f(at('axle'),axle);
        gl.drawArrays(gl.POINTS,0,241);
        const pixels=new Uint8Array(241*4);
        gl.readPixels(0,0,241,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        let width=0, faults=0;
        for (let j=0; j<241; ++j) {
          if (pixels[4*j]) ++width;
          if (pixels[4*j+1] || pixels[4*j+3] < 254) ++faults;
        }
        return {width,faults,wall:pixels[2]};
      });
    }, TYRE_FOOTPRINT_GLSL);
    const [rest, front, rear, steep] = read;
    assert.ok(rest.width > 125 && rest.width < 180);
    assert.ok(front.width > rest.width && rear.width < rest.width);
    assert.ok(front.wall > rest.wall && rest.wall > rear.wall);
    assert.ok(Math.abs(steep.width - rest.width) <= 2);
    assert.ok(read.every(item => item.faults === 0));
  } finally { await browser.close(); }
});
