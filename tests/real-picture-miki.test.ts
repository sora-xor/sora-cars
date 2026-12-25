import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import miki from '../src/game/three/real/miki.json';
import { stemWidth } from '../src/game/three/real/nature-miki';
import { buildStreetTree, natureMaterials, realForestTemplates, STREET_SPECIES } from '../src/game/three/real/nature-trees';

test('the root collar follows the six Blender sections without a seam in azimuth', () => {
  assert.equal(miki.heights.length,6);
  for (const [j,row] of miki.rings.entries()) {
    assert.equal(row.length,32);
    const h = miki.heights[j]!;
    for (let i=0; i<row.length; i++) {
      const angle = 2*Math.PI*(i/row.length - 1);
      assert.ok(Math.abs(stemWidth(angle,h) - row[i]!/1000) < 1e-6);
      assert.ok(Math.abs(stemWidth(angle,h) - stemWidth(angle + 4*Math.PI,h)) < 1e-6);
    }
  }
  assert.ok(Math.max(...miki.rings[0]!) > 1300 && Math.max(...miki.rings.at(-1)!) < 1070);
});

test('near bark has a continuous tangent frame independent of the radial twig expansion', t => {
  const forest = realForestTemplates();
  const street = [...STREET_SPECIES, 'oak','beech','maple','pine','sakura','sugi'] as const;
  const near = street.map(tree => buildStreetTree(tree,112,0));
  t.after(() => {
    for (const tree of [...forest, ...near]) { tree.bark.dispose(); tree.leaves.dispose(); }
  });
  const u = new THREE.Vector3(), n = new THREE.Vector3(), radial = new THREE.Vector3();
  for (const { bark } of [...near,...forest.filter((_,i) => i%3===0)]) {
    const normal = bark.getAttribute('natureBarkNormal'), tangent = bark.getAttribute('tangent');
    const radius = bark.getAttribute('natureBarkRadius');
    assert.ok(normal.normalized && normal.array instanceof Int8Array);
    assert.ok(tangent.normalized && tangent.array instanceof Int8Array);
    assert.equal(normal.count,radius.count);
    assert.equal(tangent.count,radius.count);
    let slopes = 0;
    for (let i = 0; i < normal.count; i++) {
      n.fromBufferAttribute(normal,i);
      u.fromBufferAttribute(tangent,i);
      radial.fromBufferAttribute(bark.getAttribute('normal'),i);
      assert.ok(Math.abs(n.length()-1)<.008 && Math.abs(u.length()-1)<.008);
      assert.ok(Math.abs(n.dot(u))<.014 && tangent.getW(i) === 1);
      assert.ok(n.dot(radial)>.43);
      // Even on the gently tapering black pine, enough of the ring
      // turns by over five degrees to distinguish it from a cylinder.
      if (n.normalize().dot(radial) < Math.cos(Math.PI/36)) slopes++;
    }
    assert.ok(slopes >= 10);
    // The last vertex of each ring duplicates the first at a different U.
    const sides = Math.round(Math.PI/Math.acos(radius.getY(0)));
    assert.ok(sides>=18);
    for (const item of [normal,tangent]) {
      const k = item.itemSize;
      assert.deepEqual(item.array.slice(0,k),item.array.slice(k*sides,k*(sides+1)));
    }
  }
  for (const [i,{bark}] of forest.entries()) if (i%3) {
    assert.ok(!bark.hasAttribute('tangent') && !bark.hasAttribute('natureBarkNormal'));
  }
  const shader = { ...THREE.ShaderLib.standard, uniforms:{}, defines:{} } as THREE.WebGLProgramParametersWithUniforms;
  natureMaterials('conifer').bark.onBeforeCompile(shader, undefined as never);
  assert.match(shader.vertexShader, /objectNormal = normalize\(natureBarkNormal\)/);
  assert.match(shader.vertexShader, /transformed \+= normalize\(normal\) \* \(natureTo - natureTube.x\)/);
});

test('cedar sprays arch along the bough and broadleaf corners twist around the petiole', () => {
  const sugi = buildStreetTree('sugi',7,0), oak = buildStreetTree('oak',7,0);
  try {
    const vertices = (g: THREE.BufferGeometry) => (i: number) => new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'),i);
    const p = vertices(sugi.leaves), q = vertices(oak.leaves);
    const uv = sugi.leaves.getAttribute('uv');
    assert.deepEqual([...sugi.leaves.index!.array.slice(0,12)],[0,4,5,0,5,3,4,1,2,4,2,5]);
    for (const [a,b,mid] of [[0,1,4],[3,2,5]]) {
      assert.ok(p(a).lerp(p(b),.5).distanceTo(p(mid)) > .035);
      assert.ok(Math.abs(.5*(uv.getX(a)+uv.getX(b))-uv.getX(mid)) < 1e-6);
      assert.equal(uv.getY(a),uv.getY(mid));
    }
    assert.ok(sugi.leaves.index!.count/3 <= 698);
    const count = oak.leaves.getAttribute('position').count;
    assert.equal(oak.leaves.index!.count, count/4*6);
    for (let i=0; i<count; i+=4) {
      const a=q(i), b=q(i+1).sub(a), c=q(i+2).sub(a), d=q(i+3).sub(a);
      const height = Math.abs(d.dot(b.cross(c).normalize()));
      assert.ok(height > .03);
    }
  } finally {
    for (const tree of [sugi,oak]) { tree.bark.dispose(); tree.leaves.dispose(); }
  }
});
