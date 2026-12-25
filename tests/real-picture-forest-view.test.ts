import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ForestMass } from '../src/game/three/forest-mass';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { ForestView } from '../src/game/three/real/forest-view';
import { barkThin, natureUniforms } from '../src/game/three/real/nature-trees';

test('forest views preserve every intersecting crown, lean, bark, lamp and tint in order', t => {
  const original = getPicture();
  setPicture('real');
  t.after(() => setPicture(original));
  const scene = new THREE.Scene(), forest = new ForestMass();
  scene.add(forest.group);
  forest.setCourse({
    length: 6000, circuit: false, from: 3100, to: 3750,
    pose: p => ({ x: 0, y: 0, z: p, heading: 0, width: 6 }),
    groundAt: (x,z) => x*.1 + Math.sin(z*.1), clear: () => true, wooded: () => true,
    lamps: [{x:6,y:6,z:3180}], season: 'autumn',
  });
  forest.place(3160);
  scene.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(55,16/9,.1,450);
  camera.position.set(0,2,3152); camera.lookAt(0,2,3180); camera.updateMatrixWorld();
  camera.projectionMatrix.elements[8] += .16;
  const cube = new THREE.CubeCamera(.1,145,new THREE.WebGLCubeRenderTarget(128));
  cube.coordinateSystem = THREE.WebGLCoordinateSystem; cube.updateCoordinateSystem();
  cube.position.set(0,1,3160); cube.updateMatrixWorld(true);
  t.after(() => cube.renderTarget.dispose());
  const meshes = forest.group.children as THREE.InstancedMesh[];
  const pairs = meshes.filter((_,i) => !(i%2)).map((crown,i) => {
    const bark = meshes[i*2+1]!;
    const ranges = [crown.instanceMatrix, crown.geometry.attributes.forestTint, crown.geometry.attributes.forestLamp];
    const box = crown.geometry.boundingBox!.clone().union(bark.geometry.boundingBox!);
    const matrix = new THREE.Matrix4();
    const trees = Array.from({length:crown.count}, (_,slot) => {
      crown.getMatrixAt(slot,matrix);
      return box.clone().applyMatrix4(matrix).expandByScalar(.05);
    });
    return {crown,bark,trees,ranges,arrays:ranges.map(a => a.array)};
  });
  for (const lens of [camera, ...cube.children as THREE.Camera[]]) {
    const view = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse));
    let kept = 0, full = 0;
    forest.beginView(scene,lens);
    for (const {crown,bark,trees,ranges,arrays} of pairs) {
      assert.equal(crown.count,bark.count);
      assert.equal(crown.visible,bark.visible);
      assert.equal(crown.instanceMatrix,bark.instanceMatrix);
      full += trees.length; kept += crown.count;
      let target = 0;
      for (let i = 0; i < trees.length; i++) {
        if (target >= crown.count || arrays[0]![16*i+12] !== crown.instanceMatrix.array[16*target+12]) {
          assert.ok(!view.intersectsBox(trees[i]!), crown.name);
          continue;
        }
        ranges.forEach((a,j) => {
          for (let k = 0; k < a.itemSize; k++)
            assert.equal(a.array[target*a.itemSize+k],arrays[j]![i*a.itemSize+k]);
        });
        target++;
      }
      assert.equal(target,crown.count);
    }
    assert.ok(kept < .8*full);
    forest.endView();
    for (const {crown,bark,trees,ranges,arrays} of pairs) {
      assert.equal(crown.count,trees.length); assert.equal(bark.count,trees.length);
      assert.equal(crown.visible,trees.length>0); assert.equal(bark.visible,trees.length>0);
      ranges.forEach((a,j) => assert.equal(a.array,arrays[j]));
    }
  }
});

test('sway, shoot retraction and screen-space bark can each keep a tree touching a clip plane', t => {
  const wind = natureUniforms.natureWind.value, pixels = barkThin.pixels.value;
  t.after(() => { natureUniforms.natureWind.value = wind; barkThin.pixels.value = pixels; });
  const lens = new THREE.OrthographicCamera(-1,1,20,-20,.01,100);
  const make = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(2*size), size);
  const crown = new THREE.InstancedMesh(new THREE.BoxGeometry(.1,4,.1).translate(0,14,0), new THREE.MeshBasicMaterial(), 2);
  const bark = new THREE.InstancedMesh(crown.geometry.clone(), crown.material, 2);
  bark.instanceMatrix = crown.instanceMatrix;
  bark.geometry.setAttribute('natureBarkRadius',new THREE.Float32BufferAttribute([.1,1],2));
  crown.setMatrixAt(0,new THREE.Matrix4().makeTranslation(1.19,0,-20));
  crown.setMatrixAt(1,new THREE.Matrix4().makeTranslation(5,0,-20));
  const view = new ForestView(crown,bark,make(3),make(4));
  natureUniforms.natureWind.value = barkThin.pixels.value = 0;
  view.begin(lens); assert.equal(crown.count,0); view.end();
  natureUniforms.natureWind.value = 2;
  view.begin(lens); assert.equal(crown.count,1); view.end();
  natureUniforms.natureWind.value = 0; barkThin.pixels.value = 1;
  view.begin(lens); assert.equal(crown.count,1); view.end();
  barkThin.pixels.value = 0;
  crown.geometry.setAttribute('haSite',new THREE.Float32BufferAttribute([-.2/32,15/32,0,-1],4));
  const withSocket = new ForestView(crown,bark,make(3),make(4));
  withSocket.begin(lens); assert.equal(crown.count,1); withSocket.end();
  assert.equal(crown.count,2);
});
