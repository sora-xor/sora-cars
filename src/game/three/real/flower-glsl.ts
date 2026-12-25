/** The second photograph should fall differently on each spray. Use
 * undeformed tree space so its pattern follows wind and stays identical
 * in the colour and shadow passes. No per-instance or per-frame state. */
export function blossomPattern(shader: { vertexShader: string; fragmentShader: string }): void {
  const varying = 'varying vec2 vSprayPhase;\n';
  shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vSprayPhase = vec2(.24 * position.x + .17 * position.z, .27 * position.y - .13 * position.z);`);
  shader.fragmentShader = varying + shader.fragmentShader;
}

/**
 * A photo on the full branch is a good silhouette at a distance, but at
 * driving distance one of its leaves can be half a metre across. Read the
 * same atlas again over a smaller, oblique patch inside the silhouette.
 * Use the unfurled gradients at the cell boundaries, and let the original
 * coverage-preserving mips take over where the twigs go subpixel.
 *
 * This runs in the cutout stage of BOTH the shadow and beauty shaders.
 * No extra bindings. Skip needles, the maple row and ground cover.
 */
export function crownDetailGlsl(atlas: string, colour: boolean): string {
  if (atlas !== 'blossom' && atlas !== 'street' && atlas !== 'mountain') return '';
  const bloom = atlas === 'blossom';
  const eligible = bloom ? '' : atlas === 'mountain'
    ? ' && vMapUv.y > .25 && vMapUv.y < .5 && vMapUv.x > .5'
    : ' && (vMapUv.y > .25 || vMapUv.x < .5)';
  return /* glsl */ `
    vec2 twigUV = mat2(2.62, 1.17, -1.19, 2.93) * vMapUv${bloom ? ' + vSprayPhase' : ''};
    vec2 twigDx = dFdx(twigUV), twigDy = dFdy(twigUV);
    float twigDetail = 1. - smoothstep(3.9, 5.6, natureLod);
    if (twigDetail > 0. && natureAlpha > .14${eligible}) {
      // The four blossom cells all belong to one species. For the autumn
      // and street atlases fold the sample back into its original cell.
      ${bloom ? 'vec2 shootUV = 1. - abs(fract(twigUV * .5 + .21) * 2. - 1.);' :
        'vec2 shootUV = (floor(vMapUv * 4.) + .82 - abs(fract(twigUV * 2.92) - .5) * 1.37) * .25;'}
      vec4 sprayTip = textureGrad(map, shootUV, twigDx, twigDy);
      float tipWeight = smoothstep(.14, .78, sprayTip.a);
      // A few back leaves show in the gaps. Allow thin shoots to project
      // a little beyond the parent silhouette.
      natureAlpha += twigDetail * (tipWeight * .8 - ${bloom ? '.54' : '.59'});
      ${colour ? `
      float leafLight = dot(sprayTip.rgb, vec3(.28, .6, .12));
      vec3 fineShade = mix(vec3(.32, .38, .46), vec3(.68 + ${bloom ? '.88' : '1.5'} * leafLight), tipWeight);
      diffuseColor.rgb *= mix(vec3(1.), fineShade, twigDetail);` : ''}
    }${bloom ? `
    // Enclose each photograph inside its own 2 x 2 atlas cell. As
    // anisotropic filtering sees the next spray, the dark twig at the
    // opposite edge can otherwise turn into a straight floating line.
    // Use the scan's own opacity to keep distinct flowers at the rim.
    vec2 petalUV = abs(fract(2. * vMapUv) - .5);
    float petalEdge = max(petalUV.x, petalUV.y);
    natureAlpha *= 1. - natureCardEdge * smoothstep(.407 + .05 * sampledDiffuseColor.a, .5, petalEdge);` : ''}
    // A dense second sample can push coverage above one. The edge-on
    // cutoff rises to 1.01 and must still be able to hide the entire card.
    natureAlpha = min(1., natureAlpha);`;
}

/**
 * Close-up marks on the blossom photographs. Each spray inherits the size,
 * rotation, wind and shadow of its own branch. Fade to the original clustered
 * flowers once the print is too small to resolve individual petals.
 */
export const YOSHINO_GLSL = /* glsl */ `
  vec2 spray = vMapUv * 23. + vSprayPhase * 3.2 + vec2(vNatureTree * 2.61, vNatureShell * .84);
  vec2 span = fwidth(spray);
  float detail = 1. - smoothstep(.14, .46, max(span.x, span.y));
  float shell = smoothstep(.12,.88,vNatureShell);
  // A canopy has a cooler heart than its tips. Give the pinks enough
  // separation to remain pink through the sunset light.
  vec3 shellPaint = mix(vec3(.72,.52,.97), vec3(.99,.94,1.17), shell);
  diffuseColor.rgb *= mix(vec3(1.), shellPaint, natureBlossomRose);
  if (detail > .0) {
    // A staggered set of loose flower heads. Tilt the five-petal cups
    // independently and warm their stamens, keeping the dark twigs visible.
    spray.x += floor(spray.y) * .5;
    vec3 seed = fract(floor(spray).xyx * vec3(.1031, .103, .0973));
    seed += dot(seed, seed.yzx + 33.33);
    vec3 bud = fract((seed.xxy + seed.yxx) * seed.zyx);
    vec2 p = (fract(spray) - .5 - (bud.xy - .5) * .28) * vec2(1., 1.04 + bud.z * .3);
    float r = length(p), theta = atan(p.y, p.x + .00001) + 6.28 * bud.z;
    float lobe = .5 + .5 * cos(5. * theta);
    float outline = (.31 + .124 * bud.y) * (.62 + .45 * sqrt(lobe) - .085 * pow(lobe, 12.));
    float edge = clamp(.43 * (span.x + span.y), .018, .12);
    float fill = 1. - smoothstep(outline - edge, outline + edge, r);
    float petal = smoothstep(.045, .31, r) * (.46 + .54 * lobe);
    vec3 pink = mix(vec3(.95,.16,.37), vec3(1.28,.96,1.21), petal);
    pink += vec3(.42,.30,.06) * (1. - smoothstep(.025,.067,r));
    float value = dot(diffuseColor.rgb, vec3(.52,.26,.22));
    vec3 light = pink * (.18 + value * 1.26) * (.72 + .42 * bud.x);
    float cover = detail * smoothstep(.08,.32,value) * smoothstep(.08,.33,bud.z);
    diffuseColor.rgb *= 1. - .41 * cover * (1. - fill);
    diffuseColor.rgb = mix(diffuseColor.rgb, light, cover * fill * .45);
  }
  // Multiple layers of petals extinguish direct light within the crown.
  // Keep the fine contrast from the scan in the backlit tips as well.
  float pale = dot(diffuseColor.rgb, vec3(.24,.66,.1));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(pale), .33) * (.48 + .31 * shell);
`;
