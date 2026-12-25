import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { WebGLAttributes } from 'three/src/renderers/webgl/WebGLAttributes.js';
import { WebGLBindingStates } from 'three/src/renderers/webgl/WebGLBindingStates.js';
import { PedestrianRails } from '../src/game/three/infrastructure';
import { staticCasterSignature } from '../src/game/three/real/shadows';

// Exercise Three's actual offset and divisor selection using a CPU recorder.
// No WebGL context is created.
function pointerRecorder() {
  const offsets: number[] = [], strides: number[] = [], divisors: number[] = [];
  let uploads = 0;
  const gl = {
    INT: 5124, UNSIGNED_INT: 5125, FLOAT: 5126,
    getParameter: () => 16, createBuffer: () => ({}), createVertexArray: () => ({}),
    bindBuffer() {}, bindVertexArray() {}, enableVertexAttribArray() {}, disableVertexAttribArray() {},
    bufferData() { uploads++; }, bufferSubData() { uploads++; },
    vertexAttribDivisor(i: number, divisor: number) { divisors[i] = divisor; },
    vertexAttribPointer(i: number, _size: number, _type: number, _normalized: boolean, stride: number, offset: number) {
      offsets[i] = offset; strides[i] = stride;
    },
  } as unknown as WebGLRenderingContext;
  const attributes = new WebGLAttributes(gl), bindings = new WebGLBindingStates(gl,attributes);
  const program = {
    id: 12, getAttributes: () => ({ instanceMatrix: { location:0, locationSize:4 }, instanceColor: { location:4, locationSize:1 } }),
  } as unknown as Parameters<WebGLBindingStates['setup']>[2];
  return {
    project(mesh: THREE.InstancedMesh) {
      // The renderer uploads here, before onBeforeRender changes the offset.
      for (const attr of Object.values(mesh.geometry.attributes)) attributes.update(attr,gl.ARRAY_BUFFER);
      attributes.update(mesh.instanceMatrix,gl.ARRAY_BUFFER);
      attributes.update(mesh.instanceColor!,gl.ARRAY_BUFFER);
    },
    draw(mesh: THREE.InstancedMesh, material: THREE.Material) {
      const g = mesh.geometry;
      bindings.setup(mesh, material, program, g, g.index!);
      assert.deepEqual(divisors,[1,1,1,1,1]);
      assert.deepEqual(strides,[64,64,64,64,12]);
      const first = offsets[0]! / 64;
      assert.deepEqual(offsets,[64*first,64*first+16,64*first+32,64*first+48,12*first]);
      return first;
    },
    get uploads() { return uploads; },
  };
}

test('pipe draws offset both enamel and matrix bindings, keep every intersecting run and leave static casters intact', () => {
  const row = new PedestrianRails(200,()=>{}), scene = new THREE.Scene(), course = {};
  const camera = new THREE.PerspectiveCamera(70,1.6,.15,170);
  const shadow = new THREE.OrthographicCamera(-25,25,25,-25,.1,105);
  const cube = new THREE.CubeCamera(.15,160,new THREE.WebGLCubeRenderTarget(128));
  cube.coordinateSystem = THREE.WebGLCoordinateSystem; cube.updateCoordinateSystem();
  cube.position.set(0,1,-90); cube.updateMatrixWorld(true);
  const webgl = { isWebGLRenderer:true } as unknown as THREE.WebGLRenderer;
  const fallback = {} as THREE.WebGLRenderer;
  const place = (p: number, side: number) => new THREE.Vector3(5*side+20*Math.sin(p/45),.7+p*.012,-p);
  function fill(key: number) {
    row.begin(course,key);
    for (let i=0; i<98; i++) for (const side of [-1,1]) {
      const p = 5*i+100*key;
      row.add(place(p,side),place(p+5,side),.17,i%47===0, i%2 ? 'nikko' : 'town');
    }
    row.end();
  }
  fill(0);
  const meshes = [row.rails,row.posts];
  scene.add(...meshes); scene.updateMatrixWorld(true);
  const signature = staticCasterSignature(meshes,scene);
  for (const mesh of meshes) {
    const gl = pointerRecorder(), n = mesh.count, version = mesh.instanceMatrix.version;
    let uploads = 0, shifted = 0;
    const views = [camera,shadow,...cube.children as THREE.Camera[],camera];
    for (const renderer of [fallback,webgl]) for (const lens of views) {
      const sun = lens === shadow;
      if (lens === camera || sun) {
        lens.position.set(0,2,-120); lens.updateMatrixWorld();
      }
      const draw = [renderer,scene,lens,mesh.geometry,row.material,null!] as const;
      const depth = [renderer,scene,camera,shadow,mesh.geometry,row.material,null!] as const;
      gl.project(mesh);
      if (sun) mesh.onBeforeShadow(...depth);
      else mesh.onBeforeRender(...draw);
      const first = gl.draw(mesh,row.material);
      if (renderer === fallback) assert.equal(first,0);
      else if (first > 0) ++shifted;
      if (!uploads) uploads = gl.uploads;
      assert.equal(gl.uploads,uploads);
      const g = mesh.geometry;
      assert.equal(g.attributes.instanceMatrix.array,mesh.instanceMatrix.array);
      assert.equal(g.attributes.instanceColor.array,mesh.instanceColor!.array);
      assert.ok(first+mesh.count <= n);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse));
      const matrix = new THREE.Matrix4();
      for (let i=0; i<n; ++i) if (i < first || i >= first+mesh.count) {
        mesh.getMatrixAt(i,matrix);
        assert.ok(!frustum.intersectsSphere(g.boundingSphere!.clone().applyMatrix4(matrix)));
      }
      if (sun) mesh.onAfterShadow(...depth);
      else mesh.onAfterRender(...draw);
      assert.equal(mesh.count,n);
      assert.equal(mesh.instanceMatrix.version,version);
      assert.equal(staticCasterSignature(meshes,scene),signature);
      assert.equal((g.attributes.instanceMatrix as THREE.InterleavedBufferAttribute).offset,0);
      assert.equal((g.attributes.instanceColor as THREE.InterleavedBufferAttribute).offset,0);
    }
    assert.ok(shifted >= 3);
  }
  const version = (row.posts.geometry.attributes.instanceMatrix as THREE.InterleavedBufferAttribute).data;
  const old = version.version;
  fill(0); assert.equal(version.version,old);
  fill(1); assert.equal(version.version,old+1);
  for (const mesh of meshes) { mesh.dispose(); mesh.geometry.dispose(); }
  row.material.dispose(); cube.renderTarget.dispose();
});
