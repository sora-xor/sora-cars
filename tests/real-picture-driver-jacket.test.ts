import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { illustratedPart } from '../src/game/three/real/car-enamel';
import { jacketPattern } from '../src/game/three/real/driver-jacket';

test('the driver’s belt crosses the right shoulder and clears the entire left breast emblem', () => {
  const file = new URL('../public/assets/models/driver/authoring/seated-fit.json', import.meta.url);
  const { bones, pelvis } = JSON.parse(readFileSync(file,'utf8'));
  const joint = (name: string, end: 'head' | 'tail') => {
    const p = new THREE.Vector3().fromArray(bones[name][end]);
    p.x -= pelvis[0];
    return p;
  };
  const { webbingAt, webbingAxis, webbingHalf, crest, zipTop } = jacketPattern;
  const normal = new THREE.Vector3(...webbingAxis);
  const across = (p: THREE.Vector3) => p.clone().sub(new THREE.Vector3(0,...webbingAt)).dot(normal);
  assert.ok(Math.abs(normal.length() - 1) < .002);
  // The strap must pass across the clavicle, between its two ends.
  assert.ok(across(joint('clavicle.R','head')) > webbingHalf);
  assert.ok(across(joint('clavicle.R','tail')) < -webbingHalf);
  assert.ok(across(joint('spine02','tail')) < -webbingHalf);
  assert.ok(across(joint('spine01','tail')) > webbingHalf);
  const [x,y,r] = crest;
  const breast = joint('breast.L','tail');
  assert.ok(Math.hypot(breast.x - x,breast.y - y) < r);
  assert.ok(zipTop < joint('clavicle.L','head').y && zipTop > y + r);
  // Allow for the cloth sloping away from the windscreen and the
  // raised binding and its stitching beyond the embroidered disc.
  for (const z of [-.065,.02]) for (let i = 0; i < 64; i++) {
    const t = i * Math.PI / 32;
    const px = x + (r+.004)*Math.cos(t);
    const py = y + ((r+.004)*Math.sin(t) + .11*(z+.013)) / .94;
    assert.ok(across(new THREE.Vector3(px,py,z)) > webbingHalf + .0062);
    assert.ok(px > .011, 'emblem clears the zip tape');
  }
});

test('the windbreaker relief feeds the cabin light once and does not cover the gloves', () => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  illustratedPart('shirt', undefined, 0, undefined, new THREE.Texture()).compile(shader);
  const fragment = shader.fragmentShader.slice(shader.fragmentShader.indexOf('void main()'));
  const relief = fragment.indexOf('normal = gloveBump(normal,vViewPosition,rise');
  assert.ok(relief > fragment.indexOf('#include <normal_fragment_maps>'));
  assert.ok(relief < fragment.indexOf('cabinLight(vViewPosition, normal'));
  assert.equal(fragment.match(/cabinLight\(vViewPosition/g)?.length, 1);
  assert.ok(fragment.indexOf('gloveCuff(') > fragment.indexOf('soraEmbroidery('));
  assert.equal(fragment.match(/texture2D\(soraClubPatch/g)?.length,1);
  assert.match(fragment,/facing \|\| sleeve/);
});
