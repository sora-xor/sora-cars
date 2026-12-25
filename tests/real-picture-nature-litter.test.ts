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

test('real picture: fallen leaves lie at true size in small drifts, dull, curled at the rim, wet in the rain; outside it nothing changes', async () => {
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
  assert.match(real.customProgramCacheKey(), /test-leaves:r26-nature-litter-v5/);
  const frag = shader.fragmentShader;
  // Each painted square is a drift of small leaves: two grids of four cells across it (critique 2 E1), and the city's
  // own cut is disarmed (its leaf frame a point inside the leaf, its shape the diamond) before it runs, re-armed after.
  assert.match(frag, /vec2 g = \(q \+ 1\.\) \* 2\. \+ k \* \.5/);
  assert.match(frag, /natureLitterCell\(natureQ, 0\., natureSeed\), natureCellB = natureLitterCell\(natureQ, 1\., natureSeed\)/);
  const disarm = frag.indexOf('#define vLeaf vec2(0.)'), city = frag.indexOf('#include <color_fragment>'), rearm = frag.indexOf('#undef vLeaf');
  assert.ok(frag.indexOf('vec2 natureQ = vLeaf;') < disarm && disarm < city && city < rearm, 'read the leaf frame, disarm, the city\'s cut, re-arm');
  assert.ok(frag.indexOf('#define cityLeafShape 0.') > 0);
  // Every screen derivative is taken before the first discard (Codex review1 #21: undefined after it at the cut edge).
  const discard = frag.indexOf('discard;');
  assert.ok(discard > 0 && frag.indexOf('float natureQSpan = max(fwidth(natureQ.x), fwidth(natureQ.y));') < discard);
  assert.doesNotMatch(frag.slice(discard), /fwidth|dFdx|dFdy/);
  // Not the leaf material: refused loudly rather than compiled wrong.
  const other = new THREE.MeshStandardMaterial();
  decorateRealLitter(other);
  assert.throws(() => compile(other), /fallen-leaf/);
  setPicture('pixel');
});

test('real picture: a road leaf rests clear of the lane paint and the wheel paths; kerb drifts lie in the gutter', async () => {
  const { realLitterAcross } = await import('../src/game/three/real/nature-litter');
  for (const half of [2.6, 3.5, 5.5]) {
    // real/road.ts's paint: centre .07-.19, divider .48 half +-.075, edge .945 half +-.075; wheel paths at each lane's
    // centre +-.82 (+-.3 wide).
    const paint: [number, number][] = [[.07, .19], [.48 * half - .075, .48 * half + .075], [.945 * half - .075, .945 * half + .075]];
    const lane1 = .5 * (.08 + .48 * half), lane2 = .5 * (.48 + .945) * half;
    const ruts = [lane1 - .82, lane1 + .82, lane2 - .82, lane2 + .82];
    let last = -Infinity;
    for (let i = 0; i <= 200; i++) {
      const x = (half - .6) * i / 200, rest = realLitterAcross(x, half, false), a = Math.abs(rest);
      assert.ok(rest >= last - 1e-9, 'monotonic'); last = rest;
      // A drift reaches about .22 m from its middle: clear of the lines, and of a wheel path (.3 m each side of its middle).
      for (const [from, to] of paint) assert.ok(a <= from - .25 + 1e-9 || a >= to + .25 - 1e-9, `blown leaf at ${a.toFixed(2)} clear of the paint ${from}-${to} (half ${half})`);
      if (half >= 3) for (const rut of ruts) assert.ok(Math.abs(a - rut) >= .52 - 1e-9, `blown leaf at ${a.toFixed(2)} off the wheel path at ${rut.toFixed(2)} (half ${half})`);
      assert.equal(Math.sign(realLitterAcross(-x - 1e-6, half, false)), -1, 'its own side');
    }
    for (let i = 0; i <= 50; i++) {
      const x = half - 1.8 + 2.1 * i / 50, rest = realLitterAcross(x, half, true);
      assert.ok(rest > .945 * half + .075 + .1 && rest <= half + .3 + 1e-9, `drift at ${rest.toFixed(2)} in the gutter (half ${half})`);
    }
  }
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
  // Leaves are less saturated than the photographed clusters; petals keep their own lift toward white. (Round 27: the
  // share kept is natureKeep, the autumn maples' own under NATURE_MAPLES; then the street trees' autumn turn.)
  assert.match(street.fragmentShader, /float natureKeep = natureLeafColour;\s*#ifdef NATURE_MAPLES[^#]*natureKeep = natureMapleColour;\s*#endif\s*diffuseColor\.rgb = mix\(vec3\(dot\(diffuseColor\.rgb, vec3\(\.2126, \.7152, \.0722\)\)\), diffuseColor\.rgb, natureKeep\);\s*(#ifdef NATURE_STREET[\s\S]*?#endif\s*)?#endif/);
  assert.match(blossom.fragmentShader, /diffuseColor\.rgb = mix\(diffuseColor\.rgb, vec3\(pale\), \.33\) \* \(\.48 \+ \.31 \* shell\)/);
  // A cut-out leaf's fragments are discarded only after the normal map's derivative tangent frame (Codex review2).
  for (const s of [blossom, street]) {
    const decide = s.fragmentShader.indexOf('natureDrop = natureAlpha < natureCut;'), normal = s.fragmentShader.indexOf('natureNormalTexel.xyz * 2.0 - 1.0');
    const drop = s.fragmentShader.indexOf('if (natureDrop) discard;');
    assert.ok(decide > 0 && normal > decide && drop > normal, 'decide, then the normal map, then discard');
  }
  const bark = compile(natureMaterials('street').bark);
  assert.match(bark.vertexShader, /vNatureToward = /);
  assert.match(bark.fragmentShader, /natureSheen/);
  setPicture('pixel');
});
