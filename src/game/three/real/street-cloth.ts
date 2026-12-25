import { MAIKO, YUKATA } from '../period-city/rainwear';

// The denim pattern already has a sewn yoke, zip and raised pockets.
// Repeating the photographed jacket underneath gives it a second set of
// buttons and turns the seams into deep grooves in the normal pass.
// Take a clean cut between the two darts on the back of the jacket.
export const CLOTH_DYE = /* glsl */ `
  if (layer == 3. || layer == 7.) {
    vec2 twillUV = .25 * (vec2(3.25,1.247) + local * vec2(.5,.56));
    vec3 twillLuma = vec3(.21,.72,.07);
    float indigo = dot(textureLod(wardrobeSheet,twillUV,level).rgb,twillLuma);
    float wash = dot(textureLod(wardrobeSheet,twillUV,max(level,2.6)).rgb,twillLuma);
    // Preserve the speckles of worn yarn, with only a small amount of
    // the low-frequency wash. Let the actual chest light the broad folds.
    float flecks = (indigo-wash) / max(.19,wash);
    float fade = 1. - smoothstep(1.75,3.85,level);
    response = 1. + clamp(.56*flecks + .38*(wash-.31),-.16,.18) * fade;
  } else if (layer == 8. || layer == 2. || layer == 6.) {
    // A sleeve's silhouette already has the elbow and shoulder folds.
    // Reduce the baked-in contrast before it also drives normal relief.
    float dye = response - 1.;
    response = 1. + (layer == 8. ? .66 : .58) * dye / (1. + 1.8*abs(dye));
  }
`;

// Keep the grain in the cut panel's coordinates. Pull the weave out of
// the lighting calculation once the camera can no longer resolve a yarn.
// The larger changes in dye remain visible a little further down the street.
export const CLOTH_SURFACE = /* glsl */ `
bool cottonPrint = layer >= ${YUKATA}. && layer <= ${MAIKO}.;
bool woven = (layer >= 0. && layer <= 10.) || cottonPrint;
float nap = 0.;
if (woven) {
  bool nylon = supporterCoat || clubSleeve;
  bool jersey = !nylon && (layer == 2. || layer == 6.);
  nap = nylon ? .33 : cottonPrint ? .68 : jersey ? 1. : .81;
  vec2 mm = cottonPrint ? vec2(362.,624.) : layer == 8. ? vec2(314.,598.) : vec2(395.,584.);
  float span = max(footprint.x * mm.x,footprint.y * mm.y);
  float resolveYarn = 1. - smoothstep(.58,2.7,span);
  if (resolveYarn > 0.) {
    vec2 st = panel.xy * mm;
    // Two slanted rows of loops in the knit. In twill, alternate
    // over and under by advancing one end on each pick instead.
    vec2 phase = jersey ? st * vec2(2.84,3.57) : st * vec2(4.27,4.68);
    float yarn = jersey ? cos(phase.x + .93 * cos(phase.y)) : cos(phase.x - .47 * phase.y);
    yarn *= 1. - smoothstep(.34,jersey ? 1.14 : .85,span);
    // Break the regular thread spacing with the slight variation in
    // fibre bundles. The hash is constant on the moving garment.
    vec2 cell = st * vec2(.59,.33);
    vec2 t = fract(cell);
    t = t * t * (3. - 2. * t);
    vec2 base = floor(cell);
    vec4 n = dot(base,vec2(.1031,.11369)) + vec4(0.,.1031,.11369,.21679);
    n = fract(n);
    n = fract(n * (n + 19.19) * 13.7) - .5;
    float fleck = mix(mix(n.x,n.y,t.x),mix(n.z,n.w,t.x),t.y);
    float thread = resolveYarn * (.44 + .56 * nap) * (.159 * yarn + .58 * fleck);
    diffuseColor.rgb *= 1. + thread;
    warp += thread * .57;
  }
}
`;

// Short upright fibres return light towards the viewer, including on
// fabric facing away from a window. Use the shop direction and strength
// carried by the walking pose. Let dark dyed folds stay dark at the seams.
export const CLOTH_LIGHT = /* glsl */ `
  vec3 viewCloth = normalize(vViewPosition);
  float graze = 1. - saturate(abs(dot(normal,viewCloth)));
  float loft = graze * graze * (.28 + .72 * graze);
  float shopPower = length(vWindowLight);
  vec3 shopDir = vWindowLight / max(.001,shopPower);
  float broad = saturate(.54 + .46 * dot(normal,shopDir));
  float backlit = max(0., -dot(viewCloth,shopDir));
  float up = 1. - vWalk.z;
  vec3 yarnTint = sqrt(max(vec3(0.),diffuseColor.rgb));
  // Two large sources remain between the narrow pools of direct light.
  // Pavement returns some of the warm window light under the sleeves.
  vec3 vault = mix(vec3(.067,.079,.108),vec3(.025,.035,.085),walkNight);
  vec3 window = mix(vec3(.197,.087,.027),vec3(.246,.105,.035),walkNight);
  vec3 incident = vault * (.26 + .74 * up * up)
    + window * (shopPower * broad * broad + walkNight * (.063 + .094 * vWalk.z));
  // A downward fold loses sight of the vault. Pavement and the facing
  // shop still reach it. Use the same world vertical as the wet sleeve.
  vec3 towardSky = mat3(viewMatrix) * vec3(0.,1.,0.);
  float rise = dot(normal,towardSky);
  float occluded = (1. - smoothstep(-.83,.12,rise)) * (1. - .72*broad);
  reflectedLight.indirectDiffuse *= 1. - .42*occluded;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * incident * (1. - .38*occluded);
  reflectedLight.indirectSpecular += yarnTint * nap * (.18 + 1.42 * loft) * incident;
  // Long threads on the cuffs catch a line of the high rectangular
  // source. The yarn softens it on wool, while lacquered nylon and
  // the silk-faced cotton collars return a narrower glint.
  vec3 reflected = reflect(-viewCloth,normal);
  float ray = saturate(.5 + .5 * dot(reflected,shopDir));
  // A row of lit windows is longer than it is high. Preserve a
  // narrow reflection across a folded sleeve even when the sky
  // above it is dark. Brushed yarn softens the upper and lower edges.
  float heightGap = dot(reflected - shopDir,towardSky);
  float aperture = exp(-mix(5.6,.81,nap) * heightGap * heightGap);
  float slit = pow(ray, mix(17.,5.3,nap)) * aperture;
  float pile = (.106 + .26 * loft) * shopPower * broad * slit;
  // Cloth dyed through the pile is darker when seen end-on. Satin
  // and coated nylon retain a short, neutral reflection of the room.
  float varnish = (1. - nap) * (1. - nap);
  float crown = slit * slit * broad * broad;
  // A folded waterproof sleeve reflects the upper opening between the
  // eaves. A brushed knit spreads that image across its raised pile.
  float angle = dot(reflected,towardSky);
  float width = .11 + .34*nap;
  float opening = (angle-.46)/width;
  float skylight = exp(-opening*opening)*(.31+.69*up);
  reflectedLight.indirectSpecular += vault * skylight * (.23+.77*graze)
    * (vec3(.86*varnish) + (.34+.61*nap)*yarnTint);
  reflectedLight.indirectSpecular += window * shopPower * crown * (.38 * varnish);
  // Soft pile takes the colour of the dye. Smooth fabric on a raised
  // crease picks up an almost neutral return from the lantern core.
  float raised = smoothstep(-.24,.58,rise) * (1. - nap);
  reflectedLight.indirectSpecular += window * pile * mix(vec3(1.),yarnTint,.62 * nap);
  reflectedLight.indirectSpecular += vec3(.074,.046,.022) * raised * crown * shopPower;
  // A length of twisted yarn takes a broad band of warm light just
  // inside the silhouette. Its centre follows the folded panel as the
  // sleeve turns. Let it fall away in the shadow of the opposite side.
  float turn = dot(normal,shopDir);
  float soft = saturate(.39 + .61*turn);
  float bandLight = soft * soft * (1. - .82*soft) * (.38 + .62*backlit);
  vec3 yarnLight = window * shopPower * bandLight * (.42 + .58*nap);
  reflectedLight.indirectDiffuse += yarnLight * diffuseColor.rgb;
  reflectedLight.indirectSpecular += yarnLight * yarnTint * (.46 + 2.3*loft);
  // Tangential backlight picks up only the raised pile along the far edge.
  reflectedLight.indirectSpecular += window * yarnTint * nap * shopPower * backlit * loft;
  reflectedLight.indirectDiffuse += loft * (.25 + .23 * nap)
    * (reflectedLight.indirectDiffuse + .52 * reflectedLight.directDiffuse);
`;
