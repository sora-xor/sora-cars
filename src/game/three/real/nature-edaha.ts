import type * as THREE from 'three';
import type { NatureAtlas } from './nature-trees';

/** Sixteen Blender projections. Occupancy, access to the sky and
 * the colour of the visible tissue are all weighted by coverage. */
export function bindBoughs(shader: THREE.WebGLProgramParametersWithUniforms, map: THREE.Texture) {
  shader.uniforms.edahaAtlas = { value: map };
  shader.uniforms.edahaReady = {
    get value() {
      const image = map.image as {width:number; height:number} | null;
      return image?.width === 1024 && image.height === 1024 ? 1 : 0;
    },
  };
  shader.fragmentShader = 'uniform sampler2D edahaAtlas;\nuniform float edahaReady;\n' + shader.fragmentShader;
  // The stem and leaves both carry this coordinate through the breeze.
  // It is in object space, independent of the eye and the shadow light.
  const field = 'varying vec2 vEdaha;\n';
  shader.vertexShader = field + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vEdaha = vec2(dot(position, vec3(.41,-.17,.52)), dot(position,vec3(.29,.54,-.32)));`);
  shader.fragmentShader = field + shader.fragmentShader;
}

// Tile indices follow art/edaha/model.py. Never add leaves to the
// mountain ground-cover row, old cedar row, mirrored cores or shrubs.
const slot: Record<Exclude<NatureAtlas,'ground'>,string> = {
  street:`float boughSlot = cell.y > 2.5 ? 5. : cell.y > 1.5 ? 4. : cell.y > .5 ? 6. : 7.;
    bool boughAllowed = cell.y > .5 || cell.x < 1.5;`,
  mountain:`float boughSlot = cell.y > 1.5 ? 1. + 2.*mod(cell.x,2.) : cell.x > 1.5 ? 0. : 2.;
    bool boughAllowed = cell.y > .5 && cell.y < 2.5;`,
  blossom:`float boughSlot = 8. + mod(cell.x + cell.y,2.);
    bool boughAllowed = true;`,
  conifer:`float boughSlot = (cell.y > 1.5 ? 14. : cell.y > .5 ? 10. : 12.) + mod(cell.x,2.);
    bool boughAllowed = cell.y > 2.5 || cell.y == 1. || cell.x < 1.5;`,
};
const pigment: Record<Exclude<NatureAtlas,'ground'>,string> = {
  street:'vec3(.136,.247,.046)',
  mountain:`cell.y < 1.5 ? (cell.x < 1.5 ? vec3(.49,.184,.025) : vec3(.127,.237,.042)) :
        mix(vec3(.43,.014,.012),vec3(.96,.432,.018),pow(cell.x / 3.,2.4))`,
  blossom:'vec3(.805,.61,.698)',
  conifer:'cell.y > 1.5 ? vec3(.053,.127,.069) : vec3(.044,.094,.041)',
};

/** Grow the youngest shoots through gaps in the original foliage. Give
 * the inner layer its own lighting and keep its fine margin only while
 * the pixel footprint fits inside the bake's gutter. */
export function boughLayer(atlas: NatureAtlas, colour: boolean): string {
  if (atlas === 'ground') return '';
  const needles = atlas === 'conifer';
  return /* glsl */ `
    vec2 uvTree = vMapUv * ${atlas === 'blossom' ? '2.' : '4.'};
    vec2 cell = clamp(floor(uvTree),vec2(0.),vec2(3.));
    ${slot[atlas]}
    vec2 localLeaf = fract(uvTree) - .5;
    vec2 drift = .053*sin(vEdaha*1.46 + cell.yx);
    vec2 xy = .5 + .953*localLeaf + drift;
    vec2 edahaDx = .25*dFdx(uvTree*.953 + drift);
    vec2 edahaDy = .25*dFdy(uvTree*.953 + drift);
    ${needles ? `// Cedar fans grow from left to right in the conifer atlas.
    // Rotate the entire footprint so the new shoots follow the rachis.
    if (cell.y > 1.5) {
      xy = vec2(1.-xy.y,xy.x);
      edahaDx = vec2(-edahaDx.y,edahaDx.x);
      edahaDy = vec2(-edahaDy.y,edahaDy.x);
    }` : ''}
    float boughWeight = (1.-smoothstep(4.35,6.32,natureLod)) * (1.-smoothstep(53.,113.,natureMajor));
    if (boughAllowed && boughWeight > .001 && edahaReady > .5) {
      vec2 tile = vec2(mod(boughSlot,4.),floor(boughSlot*.25));
      vec3 baked = textureGrad(edahaAtlas,(tile+clamp(xy,.008,.992))*.25,edahaDx,edahaDy).rgb;
      vec2 detail = baked.gb / max(.05,baked.r);
      float wood = 1.-smoothstep(.09,.29,detail.y);
      float sky = smoothstep(.19,.92,detail.x);
      float tip = smoothstep(.12,.81,baked.r);
      float fringe = smoothstep(.345,.499,max(abs(localLeaf.x),abs(localLeaf.y)));
      float leaves = natureAlpha;
      // Keep the rachis. Narrow the end-on texture where it would
      // otherwise leave a straight edge across a group of fine needles.
      float clip = ${needles ? 'smoothstep(.402,.492,length(localLeaf))' : 'fringe*fringe'};
      // A bare stem belongs inside its own tuft. Suppress exposed
      // ends where the moving layer meets the edge of another card.
      float bare = wood * smoothstep(.13,.37,length(localLeaf));
      float arm = tip * (1.-fringe) * (1.-bare) * ${needles ? '.92' : '.875'};
      ${needles ? `// The pad grows above its supporting limb. Do not grow
      // a second, disconnected tuft underneath its lower edge.
      if (cell.y == 1.) arm *= smoothstep(.013,.097,localLeaf.y);` : ''}
      float thinning = ${needles ? '.92' : '.85'};
      float layered = max(leaves*(1.-clip*thinning*(1.-tip)),arm);
      natureAlpha = mix(leaves,layered,boughWeight);
      ${colour ? `
      vec3 pigment = ${pigment[atlas]};
      vec3 shade = mix(vec3(.401,.49,.57),vec3(1.18,1.15,1.02),sky);
      vec3 youth = mix(vec3(.77,.82,.81),vec3(1.18,1.07,.94),smoothstep(.22,.84,detail.y));
      vec3 colourTip = mix(pigment*youth,vec3(.097,.043,.018),wood);
      float opening = 1. - smoothstep(.08,.66,leaves);
      float branch = boughWeight*tip*(1.-bare);
      diffuseColor.rgb *= mix(vec3(1.),shade*youth,.61*branch);
      diffuseColor.rgb = mix(diffuseColor.rgb,colourTip*shade*vColor.rgb,
        branch*max(opening,.15*wood));
      ` : ''}
    }
  `;
}
