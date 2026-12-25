import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { shoots } from '../src/game/three/real/ha-shoots';
import { shootWindow } from '../src/game/three/real/ha-visibility';
import { NearbyFoliage } from '../src/game/three/real/nature-ha';
import { natureUniforms, realFloraTrees } from '../src/game/three/real/nature-trees';

const renderer = {} as THREE.WebGLRenderer, scene = new THREE.Scene();

// Independently bound each plant by projecting the vertices at both
// extremes of the shader's sine terms, including a spray's extended root.
function sweptTips(mesh: THREE.InstancedMesh) {
  const { position, uv, haMotion, wakabaRoot } = mesh.geometry.attributes;
  const p = new THREE.Vector3(), tip = new THREE.Vector3(), axis = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), delta = new THREE.Vector3(), sway = new THREE.Vector3();
  const wind = natureUniforms.natureWind.value;
  return Array.from({length:mesh.count}, (_,slot) => {
    mesh.getMatrixAt(slot,matrix);
    const envelope = new THREE.Sphere(new THREE.Vector3().setFromMatrixPosition(matrix),0);
    const bend = haMotion.getW(slot);
    delta.set(haMotion.getY(slot),0,haMotion.getZ(slot)).multiplyScalar(.075 * wind * bend * .9);
    sway.setScalar(0);
    for (let i=0; i<3; i++) {
      axis.setFromMatrixColumn(matrix,i);
      sway.addScaledVector(axis,delta.dot(axis)/Math.max(1e-15,axis.lengthSq()));
    }
    let r2 = 0;
    for (let i=0; i<position.count; ++i) {
      p.fromBufferAttribute(position,i);
      if (wakabaRoot && p.y < -.15) p.y = -wakabaRoot.getX(slot);
      const move = wakabaRoot ? p.y > 0 : uv.getX(i) < 1.5;
      const dz = move ? wind * p.y * p.y * (.039 + .04*bend) : 0;
      for (let sign=-1; sign<=1; sign+=2) {
        tip.set(p.x,p.y,p.z + sign*dz).applyMatrix4(matrix).add(sway);
        r2 = Math.max(r2,tip.distanceToSquared(envelope.center));
        tip.addScaledVector(sway,-2);
        r2 = Math.max(r2,tip.distanceToSquared(envelope.center));
        if (!move) break;
      }
    }
    envelope.radius = Math.sqrt(r2);
    return envelope.applyMatrix4(mesh.matrixWorld);
  });
}

test('each lens retains all swaying blossom tips and restores the full shadow bank', t => {
  const near = new NearbyFoliage(), tree = new THREE.Group();
  const avenue = realFloraTrees([{ species:'sakura', variant:42, colour:new THREE.Color(),
    matrix:new THREE.Matrix4() }],0,true);
  tree.add(...avenue); tree.position.set(3200,50,-1700); tree.updateMatrixWorld();
  const crown = avenue.find(m=>shoots.has(m.geometry))!;
  const anchor = new THREE.Vector3().fromArray(shoots.get(crown.geometry)!.sites,3).add(tree.position);
  const lens = new THREE.PerspectiveCamera(58,16/9,.12,600);
  const cube = new THREE.CubeCamera(.15,160,new THREE.WebGLCubeRenderTarget(128));
  cube.coordinateSystem = THREE.WebGLCoordinateSystem; cube.updateCoordinateSystem();
  const old = natureUniforms.natureWind.value;
  t.after(() => {
    natureUniforms.natureWind.value = old;
    near.dispose(); cube.renderTarget.dispose(); for (const mesh of avenue) mesh.dispose();
  });
  natureUniforms.natureWind.value = 1.8;
  let skipped = 0, total = 0;
  for (const distance of [.25,2.8]) {
    lens.position.copy(anchor).add(new THREE.Vector3(-distance,0,0)); lens.updateMatrixWorld();
    cube.position.copy(lens.position); cube.position.z -= 5; cube.updateMatrixWorld(true);
    near.update(lens.position,tree,undefined,undefined,lens);
    for (const mesh of near.group.children as THREE.InstancedMesh[]) {
      if (!mesh.visible) continue;
      const full = mesh.count, version = mesh.instanceMatrix.version, tips = sweptTips(mesh);
      for (const camera of [lens,...cube.children as THREE.Camera[]]) {
        const view = new THREE.Frustum().setFromProjectionMatrix(
          new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        const args = [renderer,scene,camera,mesh.geometry,mesh.material as THREE.Material,null!] as const;
        mesh.onBeforeRender(...args);
        total += full;
        for (let i=mesh.count; i<full; ++i) {
          assert.ok(!view.intersectsSphere(tips[i]!),mesh.name);
          ++skipped;
        }
        mesh.onAfterRender(...args);
        assert.equal(mesh.count,full);
        assert.equal(mesh.instanceMatrix.version,version);
        assert.ok(mesh.castShadow);
      }
    }
  }
  assert.ok(total > 0 && skipped > total/2);
});

test('a stretched socket can cross into frame even if its entire unextended spray is outside', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([0,-.2,0,.1,.1,0,-.1,.1,0],3));
  geometry.setAttribute('haMotion',new THREE.InstancedBufferAttribute(new Float32Array(8),4));
  geometry.setAttribute('wakabaRoot',new THREE.InstancedBufferAttribute(new Float32Array([2,0,2,0]),2));
  const mesh = new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial(),2);
  mesh.setMatrixAt(0,new THREE.Matrix4().makeTranslation(0,3,-2));
  mesh.setMatrixAt(1,new THREE.Matrix4().makeTranslation(0,20,-2));
  const lens = new THREE.PerspectiveCamera(90,1,.1,30);
  shootWindow(mesh)();
  mesh.onBeforeRender(renderer,scene,lens,geometry,mesh.material,null!);
  assert.equal(mesh.count,1);
  // A shadow pass after an interrupted colour pass sees both plants.
  mesh.onBeforeShadow(renderer,scene,lens,lens,geometry,mesh.material,null!);
  assert.equal(mesh.count,2);
  mesh.dispose(); geometry.dispose(); mesh.material.dispose();
});
