import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { setPicture } from '../src/game/three/graphics';
import { MAPLE_LEAF_GLSL } from '../src/game/three/maple-leaf-glsl';

/** A stand-in for the period city's fallen-leaf material: its own hook declares the leaf frame and cuts the outline. */
function leafMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying vec2 vLeaf;${MAPLE_LEAF_GLSL}void main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ float span = max(fwidth(vLeaf.x), fwidth(vLeaf.y)); if (mapleLeaf(vLeaf).x < span) discard; }');
  };
  material.customProgramCacheKey = () => 'test-leaves';
  return material;
}

function compile(material: THREE.Material): { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> } {
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} };
  material.onBeforeCompile(shader as never, undefined as never);
  return shader;
}

test('real picture: fallen leaves lie dull, curled at the rim, wet and glossy in the rain; outside it nothing changes', async () => {
  const { decorateRealLitter } = await import('../src/game/three/real/nature-litter');
  setPicture('pixel');
  const plain = leafMaterial();
  assert.equal(decorateRealLitter(plain), false);
  assert.equal(plain.customProgramCacheKey(), 'test-leaves');
  setPicture('real');
  const real = leafMaterial();
  assert.equal(decorateRealLitter(real), true);
  assert.equal(decorateRealLitter(real), false, 'decorated once');
  const shader = compile(real);
  assert.ok(shader.uniforms.natureWet && shader.uniforms.natureLitterTone, 'the wetness and tone uniforms are bound');
  assert.match(shader.fragmentShader, /natureRim/);
  assert.match(shader.fragmentShader, /roughnessFactor = mix\(roughnessFactor, \.3, natureWet\)/);
  // The gloss channel (PIPELINE's helper) carries the wet film.
  assert.match(shader.fragmentShader, /soraRealGloss = clamp\(float\(\.55 \* natureWet\)/);
  assert.match(real.customProgramCacheKey(), /test-leaves:r26-nature-litter-v2/);
  // The rim's span is taken before the outline's discard and only read after it: no derivative follows the discard
  // (screen derivatives are undefined there at the cut edge; Codex review1 #21).
  const frag = shader.fragmentShader, discard = frag.indexOf('discard;');
  assert.ok(frag.indexOf('float natureLitterSpan = max(fwidth(vLeaf.x), fwidth(vLeaf.y));') < frag.indexOf('#include <color_fragment>'));
  assert.ok(discard > 0 && frag.indexOf('float natureSpan = natureLitterSpan;') > discard);
  assert.doesNotMatch(frag.slice(discard), /fwidth|dFdx|dFdy/);
  // Not the leaf material: refused loudly rather than compiled wrong.
  const other = new THREE.MeshStandardMaterial();
  decorateRealLitter(other);
  assert.throws(() => compile(other), /fallen-leaf/);
  setPicture('pixel');
});

test('real picture: blossom petals are nearly white, glow beside a lamp and take the street\'s bounce light; bark takes a wet sheen', async () => {
  setPicture('real');
  const { natureMaterials } = await import('../src/game/three/real/nature-trees');
  const blossom = compile(natureMaterials('blossom').foliage), street = compile(natureMaterials('street').foliage);
  // The petals' define switches the lamp lobe's facing and density (vertex) and their sky light (fragment).
  assert.ok(blossom.uniforms.soraGiFill && blossom.uniforms.natureBlossomLamp, 'the petals read the world\'s fill and their own gains');
  // Leaves take the street's spill (lamp heads, shop fronts) and the night fill per vertex; petals keep their own.
  assert.ok(street.uniforms.soraGiFill && street.uniforms.soraGiEmitters);
  assert.match(street.vertexShader, /vNatureSpill = natureSpillLight\(natureWorld, natureNormal, \.35, natureSpillToward\) \* natureSpill/);
  assert.match(street.fragmentShader, /\(vNatureSpill \+ natureFill\) \* natureAlbedo \* mix\(natureSpillInside, 1\., vNatureShell\)/);
  assert.match(blossom.fragmentShader, /vNatureLamp \* natureBlossomLamp/);
  assert.match(blossom.fragmentShader, /natureBlossomAlbedo/);
  for (const s of [blossom, street]) assert.match(s.vertexShader, /exp\(-1\.4 \* path\)/);
  assert.match(blossom.fragmentShader, /soraGiFill/);
  // (the street crowns carry the petals' code only inside #ifdef NATURE_PETALS, and bind no fill)
  // By day the outer leaves glow against the sun.
  assert.match(street.fragmentShader, /directionalLights\[0\]\.direction/);
  // ...and the crown shades its own inside and far side from it (the leaf's depth of crown toward the sun), leaves only.
  assert.match(street.vertexShader, /vNatureCrownAt = vec4\(natureFromCrown/);
  assert.match(street.fragmentShader, /#if NUM_DIR_LIGHTS > 0 && !defined\(NATURE_PETALS\)[\s\S]*reflectedLight\.directDiffuse \*= natureShade/);
  // Leaves are less saturated than the photographed clusters; petals keep their own lift toward white.
  assert.match(street.fragmentShader, /#else\s*\/\/ Leaves in the light[^\n]*\n\s*diffuseColor\.rgb = mix\(vec3\(dot\(diffuseColor\.rgb/);
  // A cut-out leaf's fragments are discarded only after the normal map's derivative tangent frame (Codex review2).
  for (const s of [blossom, street]) {
    const decide = s.fragmentShader.indexOf('natureDrop = diffuseColor.a < natureCut;'), normal = s.fragmentShader.indexOf('natureNormalTexel.xyz * 2.0 - 1.0');
    const drop = s.fragmentShader.indexOf('if (natureDrop) discard;');
    assert.ok(decide > 0 && normal > decide && drop > normal, 'decide, then the normal map, then discard');
  }
  const bark = compile(natureMaterials('street').bark);
  assert.match(bark.vertexShader, /vNatureToward = /);
  assert.match(bark.fragmentShader, /natureSheen/);
  setPicture('pixel');
});
