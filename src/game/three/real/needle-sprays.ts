import type * as THREE from 'three';

/** Bind the measured cedar fans only to the two conifer programs. If the
 * image is still pending or could not load, keep the photographic sprays. */
export function bindNeedles(shader: THREE.WebGLProgramParametersWithUniforms, atlas: THREE.Texture) {
  shader.uniforms.natureNeedles = { value: atlas };
  shader.uniforms.natureSpraysReady = {
    get value() {
      const image = atlas.image as { width: number; height: number } | null;
      return image?.width === 512 && image.height === 512 ? 1 : 0;
    },
  };
  shader.fragmentShader = 'uniform sampler2D natureNeedles;\nuniform float natureSpraysReady;\n' + shader.fragmentShader;
}

/** art/koeda/bake.py projects a real branch from its woody collar at left
 * to the youngest needles at right. Both lights and shadows use the same
 * coordinates, cut and mip blend. Keep the old photograph at very coarse
 * footprints, where an entire branch is less than four texels wide. */
export function cedarNeedles(colour: boolean): string {
  return /* glsl */ `
    vec2 fanDx = dFdx(vMapUv) * 2., fanDy = dFdy(vMapUv) * 2.;
    float resolved = 1. - smoothstep(5.7, 7.35, natureLod);
    // At grazing angles the anisotropic LOD understates the length of
    // the footprint. Keep it from reading a neighbouring bough.
    resolved *= 1. - smoothstep(82., 179., natureMajor);
    if (vMapUv.y > .5 && natureSpraysReady > .5 && resolved > .001) {
      vec2 local = fract(vMapUv * 4.);
      float row = step(vMapUv.y,.75);
      float index = mod(floor(vMapUv.x * 4.) + 2. * row,4.);
      vec2 slot = vec2(mod(index,2.), floor(index * .5));
      bool inner = row > 0. && vMapUv.x > .75;
      bool leader = row > 0. && vMapUv.x > .5 && !inner;
      // Leader cards grow upwards. The tips of the photographed tufts
      // otherwise follow the same axis as the new needle fans.
      vec2 at = leader ? vec2(local.y,1.-local.x) : local;
      vec2 sx = leader ? vec2(fanDx.y,-fanDx.x) : fanDx;
      vec2 sy = leader ? vec2(fanDy.y,-fanDy.x) : fanDy;
      vec2 scale = inner ? vec2(1.76,1.51) : vec2(.97,.85);
      vec2 cell = (at - .5) * scale + .5;
      if (inner) cell = fract(cell);
      vec3 traced = textureGrad(natureNeedles,(slot+cell)*.5,sx*scale,sy*scale).rgb;
      float opacity = traced.r;
      if (inner) {
        // Open gaps between the inner forks as well as the outside
        // tufts. The second fan grows from the opposite side of the
        // leader, breaking the seam where neighbouring tiers meet.
        vec2 back = vec2(1.-at.x,at.y);
        float rear = textureGrad(natureNeedles, (back*vec2(.93,.82)
          + vec2(.035,.09))*.5, sx*vec2(-.93,.82), sy*vec2(-.93,.82)).r;
        float crown = smoothstep(.05,.67,max(opacity,.89*rear));
        natureAlpha *= mix(1.,.19 + .81*crown,.88*resolved);
      }
      // Resolve the stems photographed under the needles. Let real
      // gaps through on the thin tips and conserve cover at a distance.
      if (!inner && !leader) {
        float tip = smoothstep(.06,.76,at.x);
        float fan = clamp(1.14 * opacity + .12 * smoothstep(2.1, 5.8, natureLod),0.,1.);
        float cut = mix(.61,.87,tip) * resolved;
        natureAlpha = mix(natureAlpha,fan,cut);
      }
      ${colour ? `
      // The extra channels were accumulated only over visible surfaces.
      // Recover the light before tinting the old and new needles.
      vec2 surface = traced.gb / max(.055,opacity);
      float light = smoothstep(.21,.91,surface.x);
      vec3 tint = mix(vec3(.41,.48,.63),vec3(1.52,1.60,1.35),light);
      tint *= mix(vec3(.83,.94,1.07), vec3(1.22,1.14,.89), smoothstep(.19,.76,surface.y));
      float occupied = smoothstep(.04,.57,opacity);
      vec3 fill = mix(vec3(.62,.66,.74),tint,occupied);
      if (!inner) {
        // Newly exposed tips can extend beyond the colour photograph.
        // Sample their pigment from the tree's own vertex illumination.
        vec3 growth = vec3(.062,.118,.054) * vColor.rgb;
        float newTip = occupied * (1. - smoothstep(.04,.57,sampledDiffuseColor.a));
        diffuseColor.rgb = mix(diffuseColor.rgb,growth,newTip * resolved);
      }
      diffuseColor.rgb *= mix(vec3(1.),fill,resolved * natureWoodland);
      ` : ''}
    }`;
}
