import cut from './kiguchi.json';

/** The uncompressed outer coordinates of the oblique bark ends in
 * art/kiguchi/Kiguchi.blend. Positive phase selects the young shoot,
 * negative phase the older bough. XY and height fit in signed bytes. */
export function endProfile(sides: number, pole: number, y: number) {
  const model = sides === 6 ? cut.shoot : cut.bough;
  const seed = Math.abs(Math.sin(pole * .3683 + y * 3.72));
  const start = Math.floor(seed * sides) % sides;
  return {
    model, start,
    phase: (sides === 6 ? 1 : -1) * (.18 + .82 * seed),
  };
}

/** Surface coordinates above the last full ring. A planar chart at the
 * tip keeps the samples on every copy of the pole identical. The normal
 * map fades towards the centre where the cylindrical frame ends. */
export const corkChart = /* glsl */ `
#ifdef USE_TANGENT
varying vec4 vNatureCork;
vec2 barkEndUv() {
  vec2 disc = vNatureCork.xy;
  float age = vNatureCork.w;
  return vec2(disc.x + .63*disc.y, disc.y - .63*disc.x) * .121 + vec2(.54,.3) * age;
}
float barkEndMix() {
  return smoothstep(.042,.722,vNatureCork.z);
}
#endif
`;

export const corkSample = /* glsl */ `
    vec2 disc = barkEndUv() * endScale, dx = dFdx(disc), dy = dFdy(disc);
    if (vNatureCork.z > .042) {
      value = mix(value, textureGrad(tile,disc,dx,dy),barkEndMix());
    }
`;

// A narrow lip around an older scar, softer and shallower on new wood.
// Its radii come from two rings measured inside the Blender end surface.
export const corkSurface = /* glsl */ `
  float young = step(0.,vNatureCork.w);
  vec2 seam = mix(vec2(${cut.bough.scar.join(',')}), vec2(${cut.shoot.scar.join(',')}),young);
  float cap = barkEndMix();
  float pores = mix(twigPores(vMapUv),twigPores(vNatureSocket.xy),vNatureSocket.z);
  float light = 1. - smoothstep(.004,.027,barkSpan);
  chestnut += pores * vec3(.118,.081,.043) * light * (1. - cap);
  vec3 tissue = vec3(.112,.053,.026) * vColor.rgb;
  // Use the second frequency of the wood itself to vary the cuticle.
  float dye = dot(barkGrain,vec3(.34,.55,.11));
  vec3 skin = mix(diffuseColor.rgb * vec3(.56,.38,.235), tissue, .43);
  skin += vec3(.027,.011,.005) + vec3(.043,.023,.012)*smoothstep(.033,.24,dye);
  float textureWeight = smoothstep(.003,.017,vBarkSite.y);
  chestnut = mix(chestnut,skin,.76-.36*textureWeight);
  if (cap > .001) {
    vec2 at = vNatureCork.xy;
    float r = length(at) + .12 * (dye - .134) + .063*at.x;
    float lip = 1. - smoothstep(.014,.065,abs(r-seam.x));
    float fissure = 1. - smoothstep(.012,.071,abs(r-seam.y));
    vec3 cork = skin * (1.07 + .47*lip - .38*fissure);
    chestnut = mix(chestnut,cork,cap);
  }
`;
