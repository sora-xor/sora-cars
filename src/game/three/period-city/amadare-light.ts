// Stored as magnitudes of the existing signed joinery cut byte.
export const HEX_LAMP = 8, REEDS = 22, COPPER_EAVE = 48, HOPPER = 56;

// Work in the unscaled metres of art/amadare/fittings.py. The normal
// and roughness of an exposed copper lip differ from the oxide under it.
export const EAVE_SURFACE = /* glsl */ `
  bool lampCase = vHouse.z == ${HEX_LAMP}.;
  bool blind = vHouse.z == ${REEDS}.;
  bool trough = vHouse.z == ${COPPER_EAVE}.;
  bool collector = vHouse.z == ${HOPPER}.;
  float oxide = 0.;
  if ((trough || collector || lampCase) && vFinish.x > .42) {
    vec2 at = section + 2.41 * vHouse.xy;
    float trail = sin(at.x*88. + 2.68*sin(24.*at.x + 3.7*at.y) + 7.3*at.y);
    float crust = salt(floor(at*vec2(167.,88.))) - .5;
    float bloom = (.42*trail + .58*sin(52.*at.y + 3.*trail)) * distanceMask;
    float runoff = smoothstep(-.45,.65,bloom + .89 * crust * rings);
    float seam = smoothstep(.53,.64,vFinish.x);
    oxide = (.19+.79*runoff) * (1. - .89*seam);
    diffuseColor.rgb *= mix(vec3(1.12,.88,.78),vec3(.62,1.06,1.09),oxide)
      * (1. + .44*crust*rings);
    roughnessFactor = clamp(roughnessFactor + .21*oxide - .084*seam, .21,.78);
  }
  float splitReed = 0.;
  if (blind && vFinish.y > .74) {
    // Each slat sags along its span. Thin fibres follow that arc, then
    // wrap the larger rolls below the last opening.
    float bend = vHull.x*vHull.x;
    float height = (-vHull.y-.031) / (.843-.029*bend);
    float fall = height*28.;
    float reed = fract(fall);
    float skew = sin(11.*vHull.x + floor(fall)*19.);
    float yarn = sin(41.*fall + skew);
    float strand = salt(floor(vec2(vHull.x*23., fall*8.))) - .5;
    float binding = 1. - smoothstep(.938,1.01,abs(vHull.x));
    splitReed = binding * (1.-smoothstep(.89,.985,height)) * distanceMask;
    float tint = .077*yarn + .28*strand;
    diffuseColor.rgb *= 1. + splitReed * (.085*skew + rings*tint - .38*smoothstep(.31,.73,reed));
  }
`;

// The lamp shares its mounting bracket's transform, even when mirrored.
// Evaluate the filament on each paper fragment since the centre has no
// vertices. The red bands and the opaque crest retain their pigment.
export const EAVE_LIGHT = /* glsl */ `
  if (lampCase) {
    vec3 d = vHull - vec3(0.,-.505,0.);
    if (vFinish.z > .85) {
      float r2 = dot(d,d) + span*span/6.;
      float falloff = .026/max(.026,r2);
      float pool = falloff*sqrt(falloff);
      float brace = smoothstep(.119,.19,abs(d.y));
      vec2 st = vec2(vHull.x + .63*vHull.z,d.y);
      float pulp = salt(floor(st*vec2(195.,344.) + 75.*vHouse.xy)) - .5;
      float thread = sin(1170.*d.y + .6*sin(38.*st.x));
      float paper = 1. + (.31*pulp + .062*thread)*(1.-smoothstep(.001,.005,span));
      vec3 hot = vec3(.64,.343,.14) + vec3(2.66,2.58,1.73)*pool;
      totalEmissiveRadiance *= hot * paper * (1. - .55*brace) * (1. - .69*edge);
    } else {
      // The dark outer frame is backlit by the six panes. Carry a
      // warm thread around the crease under the roof and the finial.
      float nearPaper = 1.-smoothstep(.17,.37,abs(d.y));
      reflectedLight.indirectSpecular += bronze * ember * nearPaper
        * (.038 + .57*edge + .21*reveal) * (1. - .76*oxide);
    }
  }
  if (blind) {
    float through = smoothstep(.0,.91,-incidence);
    float wrap = .32 + .68 * through;
    float recess = smoothstep(.046,.32,-vHull.y);
    totalEmissiveRadiance += diffuseColor.rgb * ember * splitReed
      * strength * wrap * recess * (.46 + .88*dusk);
  }
  if ((collector || trough) && bronze > .5) {
    // The long lip sees a strip of blue sky across the street and
    // a much warmer row of windows below. Oxide softens both images.
    float rough = .046 + .114*oxide + .13*(1. - distanceMask);
    vec2 bandAt = (skyAngle - vec2(.31,-.42)) / vec2(rough,rough+.09);
    vec2 strip = exp(-bandAt*bandAt);
    vec3 returns = cool * strip.x + ember * (.43 * strip.y);
    reflectedLight.indirectSpecular += returns * (.53 + 1.48*edge)
      * (1. - .81*oxide) * (.72 + .28*metal);
  }
`;
