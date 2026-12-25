export const COFFEE = 96, COOLER = 104, CASES = 112;

// Counter coordinates are in unscaled metres, matching coffee_tools()
// in art/koharu/fittings.py. The lamp, counter and tools share one
// instanced mesh. Their contact therefore survives at oblique angles
// where the small occluders disappear from the depth buffer.
export const COUNTER_SURFACE = /* glsl */ `
  bool cafe = vHouse.z == ${COFFEE}.;
  float contact = 0.;
  if (cafe && vHull.y > .453 && vHull.y <= .499 && vFinish.y < .405 && vFinish.x < .075) {
    vec2 counter = vec2(vHull.x,-vHull.z);
    vec2 mill = abs(counter - vec2(.697,.326)) - vec2(.148,.125);
    vec2 till = abs(counter + vec2(.713,-.343)) - vec2(.166,.145);
    float box = min(length(max(mill,0.)),length(max(till,0.)));
    float pot = length(counter - vec2(.279,.418)) - .097;
    float china = min(length(counter + vec2(.164,-.419)),length(counter + vec2(.379,-.296))) - .064;
    float d = max(0.,min(box,min(pot,china)));
    float blur = min(.052,span);
    float occlusion = .56 * (1.-smoothstep(.0,.028+blur,d))
      + .33 * (1.-smoothstep(.0,.092+blur,d));
    contact = occlusion * (1. - smoothstep(.048,.17,span));
    // Elm pores run lengthwise. Grease and moisture darken the
    // wood on the serving side, between the two raised end posts.
    float grain = counter.y*278. + 3.1*sin(49.*counter.y + 3.*counter.x)
      + .95*sin(10.*counter.x + 21.*counter.y);
    float ripple = .15*sin(grain) + .092*sin(2.4*grain)*rings;
    float pore = salt(floor(counter * vec2(63.,450.))) - .5;
    float oil = smoothstep(.29,.59,counter.y) * (1. - smoothstep(.74,1.02,abs(counter.x)));
    float patina = (ripple + .43*pore*rings) * distanceMask;
    diffuseColor.rgb *= vec3(.74,.65,.58) * (1. + patina - .18*oil) * (1. - contact);
    roughnessFactor = clamp(roughnessFactor + .24*patina - .09*oil,.24,.54);
  }
`;

// A turned copper vessel gives a virtual image of the warm pendant
// and the strip of cooler sky opposite. Its rolled rim has a smaller
// radius of curvature and catches a much narrower highlight.
export const COUNTER_LIGHT = /* glsl */ `
  if (cafe) {
    float copper = step(.61,vFinish.x) * (1.-smoothstep(.26,.31,vFinish.y));
    float china = fired * (1. - smoothstep(.77,1.,vHull.y));
    float band = (skyAngle - .13) / (.109 + .23*span);
    vec3 street = exp(-band*band) * cool;
    vec3 bulbImage = pow(source, 48.) * strength * vec3(2.7,1.51,.74);
    vec3 image = street + bulbImage;
    reflectedLight.indirectSpecular += image * (copper * vec3(.96,.646,.383) + .32*china);
    if (copper > .0) {
      float lathe = sin(vHull.y*1600.) * (1.-smoothstep(.0009,.003,coverage.y));
      reflectedLight.indirectSpecular *= .89 + .19*lathe;
      totalEmissiveRadiance *= vec3(.59,.48,.39);
    }
    // Tone down the reflection of the sky under each utensil, too.
    reflectedLight.indirectSpecular *= 1. - .84*contact;
    reflectedLight.directSpecular *= 1. - .91*contact;
  }
`;
