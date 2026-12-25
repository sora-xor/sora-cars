// Physical coordinates in the open, resting face. A 48 mm repeat holds
// channels for pore height, melanin and oil. Keep the relief attached to
// the lids and mouth during speech, including when a supporter is mirrored.
export const SKIN_RELIEF = /* glsl */ `
  if (kinuReady > .5 && vWalk.x < -.5 && panel.z > -.018) {
    vec2 mm = (panel.xy - mark.xy) / vec2(1.1,1.02);
    if (mm.y > 0.) mm.y *= 1.02 * 68. / (mark.z - mark.y);
    vec2 q = vec2(abs(mm.x),mm.y);
    float turn = smoothstep(37.,70.,q.x);
    float pixelSize = max(max(footprint.x,footprint.y),turn * depthFootprint);
    float closeUp = (1.-smoothstep(.57,1.72,pixelSize)) * smoothstep(-.018,.018,panel.z);
    if (closeUp > .001) {
      float seed = float(index) * .618034;
      float oilZone = 1.-smoothstep(.5,1.2,length((q-vec2(0.,21.))/vec2(20.,26.)));
      vec2 orbit = q-vec2(32.,0.);
      float radius = length(orbit/vec2(16.8,6.5));
      float lid = smoothstep(.76,1.29,radius);
      float lidPlate = (1.-smoothstep(1.1,2.46,radius)) * (1.-ocularMask);
      float bare = mix(1., smoothstep(.033,.22,skin.r),edge);
      float flesh = closeUp * max(lid,.58*lidPlate) * bare * (1. - .55 * browGuard);
      // Continue the cheek around to the ear using rest depth. Rotate
      // and distort the repeat over the nose and cheekbone. Never use
      // the moving view direction or clock as a texture coordinate.
      mm.x += sign(mm.x) * turn * .82 * max(0.,94.-panel.z*1000.);
      vec2 sampleMM = mat2(.96,.28,-.28,.96) * mm;
      sampleMM += 2.4 * sin(mm.yx * vec2(.097,.071) + seed);
      vec2 at = sampleMM / 48. + fract(vec2(seed,seed*2.73));
      float lod = log2(max(1.,pixelSize*13.));
      vec3 pores = textureLod(kinuSkin,at,lod).rgb - vec3(.488,.523,.450);

      // Diffuse variation spans a few millimetres on the cheeks and
      // temples. Sample a broader field than the pore relief so it stays
      // visible when individual pores have dropped out of the image.
      vec2 coarse = mat2(.73,.68,-.68,.73) * at * .247 + vec2(.36,.75);
      vec2 pigment = textureLod(kinuSkin,coarse,max(0.,lod-2.)).gb - vec2(.523,.450);
      float cheek = smoothstep(12.,34.,q.x) * (1.-smoothstep(39.,84.,q.y));
      float bareSkin = flesh * (1.-ocularMask) * (1.-lidPlate) * (1.-.7*oilZone);
      diffuseColor.rgb *= 1. + bareSkin * (.44+.56*cheek)
        * (vec3(.31,.55,.64)*pigment.x + vec3(.21,-.09,-.14)*pigment.y);

      // Thin, closely spaced folds run along the eyelid. Fine skin
      // continues right up to the lash roots but stops at the tear film.
      if (lidPlate > .001) {
        float arc = orbit.y+.074*orbit.x-.015*orbit.x*orbit.x;
        vec2 gathered = vec2(orbit.x*.46,arc*1.31);
        vec3 fold = textureLod(kinuSkin,gathered / 48. + seed,lod).rgb - vec3(.488,.523,.450);
        pores = mix(pores,vec3(fold.r,.63*fold.g+.83*fold.r,fold.b),lidPlate*.83);
      }
      // Fine folds on the vermilion run across the lip, bending out at
      // the corners. The moist edge catches a narrower broken highlight.
      float lips = (1.-smoothstep(4.8,10.,abs(parting))) * (1.-smoothstep(.69,1.06,bow));
      if (lips > .001) {
        vec2 along = vec2(mm.x*(1.-.006*parting),parting*.19);
        vec3 lines = textureLod(kinuSkin,along / 48. + seed,lod).rgb - vec3(.488,.523,.450);
        pores = mix(pores,vec3(lines.r*1.32,.42*lines.g+.66*lines.r,1.6*lines.b),lips);
      }
      float age = smoothstep(3.,6.,mod(float(index),8.));
      float rim = smoothstep(31.,58.,q.x)*(1.-smoothstep(52.,92.,q.y));
      // Keep the actual height shallow. The redder, diffuse colour
      // changes less across a pit than the light reflected by the film.
      float height = pores.r * (.97 + .47*oilZone + .28*age);
      warp += height * flesh;
      diffuseColor.rgb *= 1. + flesh * (pores.g * vec3(.32,.46,.51) * (1.+.32*age)
        + min(.05,height)*.42);
      float film = flesh * (pores.b + .24 * pores.r);
      skinGloss = clamp(skinGloss + film * (.84+.45*oilZone+.77*lips),0.,1.35);
      skinFinish = -.36*film + .028*rim*flesh;
      downLight = rim*flesh*(.69+pores.g+.73*pores.r);
    }
  }
`;
