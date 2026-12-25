import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildStreetTree, CONIFER, natureMaterials } from '../src/game/three/real/nature-trees';
import { NearbyFoliage, HA_BUDGET } from '../src/game/three/real/nature-ha';
import { grazingSprays, pineBrushes, turnCedar } from '../src/game/three/real/nature-shigemi';

test('a broadleaf spray exposes a second plane even in a grazing view at both distant levels', () => {
  for (const kind of ['ginkgo','keyaki','plane','cherry','sakura','maple','beech','oak'] as const) {
    for (const level of [1,2] as const) {
      const { bark, leaves } = buildStreetTree(kind,112,level);
      const p = leaves.getAttribute('position');
      const read = (i: number) => new THREE.Vector3().fromBufferAttribute(p,i);
      assert.equal(leaves.index!.count, p.count / 4 * 6);
      assert.ok(p.count > 0);
      for (let i=0; i<p.count; i+=4) {
        const a = read(i), ab = read(i+1).sub(a), ac = read(i+2).sub(a), ad = read(i+3).sub(a);
        const left = ab.cross(ac).normalize(), right = ac.cross(ad).normalize();
        // A single plane gives zero. A fold that doubled back would
        // produce two coincident faces with opposite normals.
        const separation = left.distanceTo(right);
        assert.ok(separation > .2 && separation < 1.6, kind+' '+level+' '+i+' '+separation);
      }
      bark.dispose();
      leaves.dispose();
    }
  }
});

test('a twisted sugi bough retains both ends of its growing axis', () => {
  const xyz = [0,0,0, 2,-.4,1, 2,.2,1, 0,1,0];
  const normals = Array(4).fill([0,0,1]).flat();
  const centre = (i: number,j: number) => new THREE.Vector3().fromArray(xyz,i*3)
    .lerp(new THREE.Vector3().fromArray(xyz,j*3),.5);
  const base = centre(0,3), tip = centre(1,2);
  turnCedar(xyz,normals,0);
  assert.ok(centre(0,3).distanceTo(base) < 1e-8);
  assert.ok(centre(1,2).distanceTo(tip) < 1e-8);
  assert.ok(Math.abs(xyz[2]!) > .05 && xyz[2]! * (xyz[5]!-1) < 0);
  for (let i=0; i<12; i+=3) {
    assert.ok(Math.abs(new THREE.Vector3().fromArray(normals,i).length()-1) < 1e-7);
  }
});

test('black pine pads have full UV area on the sides and caps, with room for distant support limbs', () => {
  const [u0,v0,u1,v1] = CONIFER.pinePatch;
  for (const seed of [79,112,4409]) for (const level of [0,1,2] as const) {
    const { leaves,bark } = buildStreetTree('pine',seed,level);
    const uv = leaves.getAttribute('uv'), index = leaves.index!;
    assert.ok((bark.index!.count + index.count) / 3 < [2000,1000,800][level]!);
    if (level === 2) assert.ok(bark.index!.count / 3 > 120, 'retain wood between the pads');
    let total = 0;
    for (let i=0; i<index.count; i+=3) {
      const a = index.getX(i), b = index.getX(i+1), c = index.getX(i+2);
      const x = uv.getX(a), y = uv.getY(a);
      if (x<=u0 || x>=u1 || y<=v0 || y>=v1) continue;
      const det = (uv.getX(b)-x)*(uv.getY(c)-y) - (uv.getX(c)-x)*(uv.getY(b)-y);
      assert.ok(Math.abs(det) > .04);
      total++;
    }
    assert.ok(total > 100);
    bark.dispose();
    leaves.dispose();
  }
});

test('the light and shadow passes use the same needle gaps and leaf footprint', () => {
  for (const atlas of ['conifer','street','mountain','blossom'] as const) {
    const materials = natureMaterials(atlas);
    for (const program of ['standard','depth'] as const) {
      const colour = program === 'standard';
      const shader = { ...THREE.ShaderLib[program], uniforms:{}, defines:{} } as THREE.WebGLProgramParametersWithUniforms;
      (colour ? materials.foliage : materials.depth).onBeforeCompile(shader,undefined as never);
      assert.ok(shader.fragmentShader.includes(atlas === 'conifer' ? pineBrushes(colour) : grazingSprays));
      if (atlas === 'conifer') {
        assert.match(shader.fragmentShader,/max\(opacity,.89\*rear\)/);
        assert.match(shader.vertexShader,/modelMatrix\*span/);
      }
    }
  }
});

test('a crowded oak keeps the fork under the lens at full detail while the camera moves', () => {
  // Hakone oak at the edge of the road, expressed in tree coordinates.
  const { bark, leaves } = buildStreetTree('oak',4174,0,1);
  const scale = .456287;
  const tree = new THREE.InstancedMesh(leaves,new THREE.MeshBasicMaterial(),1);
  tree.setMatrixAt(0,new THREE.Matrix4().makeScale(scale,scale,scale));
  const near = new NearbyFoliage(), group = new THREE.Group();
  group.add(tree);
  group.updateMatrixWorld();
  const camera = new THREE.PerspectiveCamera(24,16/9,.005,100);
  const fork = new THREE.Vector3(-.24488,6.9864,3.83849).multiplyScalar(scale);
  const look = new THREE.Vector3(-.25687,6.98366,3.83563).multiplyScalar(scale);
  for (const delta of [-.005,0,.005]) {
    camera.position.set(-.25657,7.05207,3.9969).multiplyScalar(scale);
    camera.position.x += delta;
    camera.lookAt(look);
    camera.updateMatrixWorld();
    near.update(camera.position,group,undefined,undefined,camera);
    const twigs = near.group.getObjectByName('Ha / wood / shoot / close') as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    let nearest = Infinity;
    for (let i=0; i<twigs.count; i++) {
      twigs.getMatrixAt(i,matrix);
      nearest = Math.min(nearest,new THREE.Vector3().setFromMatrixPosition(matrix).distanceTo(fork));
    }
    assert.ok(nearest < .001, 'the near end of the stem is in view');
    assert.ok(near.triangles <= HA_BUDGET);
  }
  near.dispose();
  tree.dispose();
  tree.material.dispose();
  bark.dispose();
  leaves.dispose();
});
