import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { setPicture } from '../src/game/three/graphics';
import { decorateRealFarAutumn, FAR_CANOPY_ANCHOR, FAR_RIDGE_ANCHOR, FAR_SLOPE_ANCHOR, farAutumnOptions } from '../src/game/three/real/nature-farland';

test('far land: the real picture\'s autumn ridges take stands of turned broadleaves, and far cedars stay dark (round 27)', async () => {
  // The layer's anchors are far-land.ts's own lines (it adds to that shader, never edits the file).
  const farLand = await readFile(new URL('../src/game/three/period-city/far-land.ts', import.meta.url), 'utf8');
  assert.ok(farLand.includes(FAR_RIDGE_ANCHOR) && farLand.includes(FAR_CANOPY_ANCHOR) && farLand.includes('uniform vec3 landTint;'));
  assert.ok(farLand.includes(FAR_SLOPE_ANCHOR) && farLand.includes('return mix(shade, leaves, inside);'), 'the slope and crown shading hooks are present');
  assert.ok(/bool conifer = /.test(farLand), 'the canopy names its cedars');
  const fragment = `uniform vec3 landTint;\nvec3 canopy(vec3 base) { bool conifer = true; vec3 tone; float value, own; ${FAR_CANOPY_ANCHOR} 1.; return leaves; }\nvoid main() {\n${FAR_RIDGE_ANCHOR}\n}`;
  const make = () => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { farRidgeAway: { value: new THREE.Color() } }, fragmentShader: fragment }));
  const root = new THREE.Group(), land = make();
  root.add(land, new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()));
  try {
    setPicture('pixel');
    assert.equal(decorateRealFarAutumn(root, 1), 0, 'the pixel picture keeps the plan\'s paint');
    assert.equal(land.material.fragmentShader, fragment);
    setPicture('real');
    assert.equal(decorateRealFarAutumn(root, 1), 1);
    assert.equal(decorateRealFarAutumn(root, 1), 0, 'once');
    const shader = land.material.fragmentShader;
    assert.match(shader, /uniform float natureFarAutumn;\nuniform float natureFarCedar;\nuniform float natureFarBroad;\nuniform vec3 landTint;/);
    assert.ok(shader.includes(`${FAR_CANOPY_ANCHOR} (conifer ? natureFarCedar : natureFarBroad) *`));
    assert.ok(shader.indexOf('natureStand') > shader.indexOf(FAR_RIDGE_ANCHOR), 'the stands after the ridge\'s light');
    assert.equal(land.material.uniforms.natureFarAutumn!.value, farAutumnOptions.farAutumn);
    assert.ok(land.material.uniforms.natureFarCedar!.value < .6, 'a cedar darker than a maple');
    // Round 27 pass 3: the near slopes' turned crowns brighter than the land, so their colour comes through the haze.
    assert.ok(land.material.uniforms.natureFarBroad!.value > 1.5, 'turned crowns through the haze');
    // A summer route keeps the plan's green ridges.
    decorateRealFarAutumn(root, 0);
    assert.equal(land.material.uniforms.natureFarAutumn!.value, 0);
    assert.equal(land.material.uniforms.natureFarBroad!.value, 1);
  } finally { setPicture('pixel'); }
});
