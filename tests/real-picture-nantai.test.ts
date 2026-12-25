import assert from 'node:assert/strict';
import { test } from 'node:test';
import type * as THREE from 'three';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { FarLand, farLandHeights } from '../src/game/three/period-city/far-land';
import { streetScene } from '../src/game/three/period-city/street-scenes';

function mountain(picture: Picture, summer = false) {
  const saved = getPicture();
  try {
    setPicture(picture);
    const plan = streetScene('irohazaka-1986', summer, true)!.distant.find(entry => entry.land)!.land!;
    const land = new FarLand(plan);
    const mesh = land.group.getObjectByName('Period far land') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    return { land, mesh, grid: plan.grid };
  } finally { setPicture(saved); }
}

test('Nantai preserves the survey and shares the basin mesh with no interior cracks', () => {
  const { land, mesh, grid } = mountain('real');
  const g = mesh.geometry, original = farLandHeights(grid), p = g.getAttribute('position'), form = g.getAttribute('nantai');
  assert.equal(land.group.children.length, 3);
  assert.ok(g.index!.array instanceof Uint16Array && p.count < 35000);
  for (let i = 0; i < original.length; i++) assert.equal(p.getY(i), original[i]);
  let top = 0, gullies = 0, lit = 0, shade = 0;
  for (let i = 0; i < p.count; i++) {
    if (form.getX(i) < .99) continue;
    top = Math.max(top, p.getY(i));
    if (p.getY(i) > 2200 && form.getY(i) > .6) gullies++;
    if (form.getZ(i) > .9) lit++;
    if (form.getZ(i) < .1) shade++;
  }
  assert.ok(top >= 2463 && top < 2490);
  assert.ok(gullies > 60 && lit > 900 && shade > 900);
  const outside = new Set<number>();
  const edge = (a: number, b: number) => {
    if (!outside.delete(b * p.count + a)) outside.add(a * p.count + b);
  };
  const ix = g.index!.array;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i]!, b = ix[i + 1]!, c = ix[i + 2]!;
    const area = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getZ(c) - p.getZ(a)) * (p.getX(b) - p.getX(a));
    assert.ok(area > 0);
    edge(a, b); edge(b, c); edge(c, a);
  }
  assert.equal(outside.size, 2 * (grid.rows + grid.cols - 2), 'only the outer perimeter of the map is exposed');
  assert.equal(mesh.material.uniforms.farRelief!.value.z, 1);
  land.dispose();
});

test('the mountain is snow-free in summer, and Clean keeps its original survey mesh', () => {
  const summer = mountain('real', true);
  assert.ok(summer.mesh.geometry.hasAttribute('nantai'));
  assert.equal(summer.mesh.material.uniforms.farRelief!.value.z, 0);
  assert.equal(summer.mesh.material.uniforms.farCanopy!.value.y, 0);
  summer.land.dispose();
  const clean = mountain('clean');
  assert.equal(clean.mesh.geometry.getAttribute('position').count, clean.grid.cols * clean.grid.rows);
  assert.ok(!clean.mesh.geometry.hasAttribute('nantai'));
  assert.ok(!clean.mesh.material.fragmentShader.includes('nantaiSurface'));
  clean.land.dispose();
});
