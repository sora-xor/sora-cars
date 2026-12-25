// Absolute values of the signed grain direction in joineryLight.w.
export const TRANSOM = 34, WAVE = 70, LIGHTBOX = 120;

// Each lamp is centred in a separate bay of the transom. The sign
// and indigo curtains share their own light across the width instead.
export function frontageCut(name: string) {
  if (name === 'yumakado') return TRANSOM;
  if (name === 'aonami') return WAVE;
  if (name === 'sushikan' || name === 'yukanban') return LIGHTBOX;
  return 0;
}

export const FRONTAGE_SURFACE = /* glsl */ `
  bool transom = vHouse.z == ${TRANSOM}.;
  bool lightbox = vHouse.z == ${LIGHTBOX}.;
  bool wave = vHouse.z == ${WAVE}. && vFinish.y > .82;
  float drape = 0.;
  if (wave) {
    // art/yoimachi/fittings.py hangs the centre panel 63 mm lower.
    // Align the dye and weft to each curved hem, even over the print.
    float j = clamp(floor(vHull.x/.794 + .5),-1.,1.);
    float u = (vHull.x - j * .794)/.392;
    float t = (-vHull.y-.061)/(.704-.063*abs(j)-.072*u*u);
    float nap = salt(floor(vec2(u*147.,t*306.) + 51.*vHouse.xy)) - .5;
    float weft = sin(61.*u+2.3*t) + .59*sin(134.*t+u*5.);
    float wear = .08 + .47*smoothstep(.88,1.,t);
    drape = smoothstep(.037,.146,-vHull.z);
    diffuseColor.rgb *= (1.+.34*nap*rings + .067*weft*distanceMask)
      * (.65 + .35*drape) * (.72 + .28*smoothstep(.0,.26,t));
    diffuseColor.rgb += vec3(.033,.039,.042)*wear*drape;
  }
`;

export const FRONTAGE_LIGHT = /* glsl */ `
  if (lightbox) {
    if (vFinish.z > .6) {
      // A pair of fluorescent tubes behind the opal panel. Compute
      // the field here since the flat face only has perimeter vertices.
      vec2 uv = abs(vHull.xy - vec2(0.,.584));
      vec2 d = (uv.x - vec2(.136,-.136))/.149;
      vec2 glow = 1./(1.+d*d);
      float ends = 1.-.64*smoothstep(.416,.59,uv.y);
      float rim = 1.-.56*smoothstep(.245,.313,uv.x);
      float power = (.38 + 1.07*dot(glow,vec2(1.))) * ends * rim;
      totalEmissiveRadiance *= vec3(1.05,1.12,1.28) * power * (1.-.64*edge);
    }
    // Closed enamel letters and the aluminium return catch the sky
    // across the road. Preserve the ink colour against the backlight.
    float line = (skyAngle-.15)/(.049+.137*(1.-distanceMask));
    reflectedLight.indirectSpecular += cool*exp(-line*line)
      * (.091 + .36*edge + .75*vFinish.x);
  }
  if (transom) {
    float centre = .79*clamp(floor(vHull.x/.79+.5),-1.,1.);
    vec3 delta = vHull - vec3(centre,-.449,-.072);
    if (vFinish.z > .9) {
      // Opaque caps shade the neck. Leave the applied mon and lacquer
      // untouched. Resolve the 13 mm bamboo spiral only while in focus.
      float shade = 1.-.72*smoothstep(.121,.203,abs(delta.y));
      float light = .026/max(.026,dot(delta,delta)+span*span/6.);
      float spiral = cos(delta.y*483.32 + atan(delta.x,-delta.z));
      float rib = smoothstep(.43,.98,spiral);
      float fleck = salt(floor(vec2(delta.x+.71*delta.z,delta.y)*257.+vHouse.xy*93.))-.5;
      float pulp = 1. + (.06-.33*rib+.42*fleck)*(1.-smoothstep(.0013,.006,span));
      vec3 glow = vec3(.47,.27,.093)+vec3(1.44,1.34,1.14)*light*light;
      totalEmissiveRadiance *= glow*shade*pulp*(1.-.72*edge);
    } else {
      float fan = 1.-smoothstep(.25,.49,abs(delta.x));
      reflectedLight.indirectSpecular += ember * fan * (.12+.51*edge)
        * strength * (bronze + .27*reveal);
    }
  }
  if (wave) {
    // Grazing fibres lose the deep indigo of the ground weave.
    reflectedLight.indirectSpecular += (.41+.59*drape)*edge
      * (cool*.29 + ember*strength*.084);
  }
`;
