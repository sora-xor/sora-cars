/** Kaname. Use the bind-space pattern through the wave and reuse the
 * eye and skin channels only on the supporters' garments. Mark the
 * panels per piece, including the zips fitted to the optional GLB. */
export const CLUB_PATTERN = /* glsl */ `
if (supporter) {
  float cut = 0.;
  if (garment.w == 8. && joint == 0. && position.y > 1.26) cut = 1.; // lapel
  if (garment.w == 6.) cut = 2.; // jersey
  if (garment.w == 8. && joint == 4.) cut = 3.; // raised sleeve
  if (garment.w == 30.) cut = joint == 2. ? 4. : 5.; // resting arm and gusset
  if (garment.w == -1. && joint == 0. && position.y > .82 && garment.y < .55)
    cut = garment.y > .47 ? 6. : 7.; // teeth and pull
  if (cut > 0. || garment.w == 0.) {
    vCut = vec3(position.xy * 1000., cut);
    #ifdef SORA_COAT_SHADE
      vLook = vec3(coatShade(color.r / .31), variant, sweepSpeed);
    #else
      vLook = vec3(color.r / .31, variant, sweepSpeed);
    #endif
  }
}
`;

// All distances in mm. Avoid a line that jumps from a full pixel to
// nothing as the camera pulls away from the rail.
export const CLUB_STITCH = /* glsl */ `
float seamCoverage(float x, float radius, float pixel) {
  float span = max(.08,.52 * pixel);
  return (1.-smoothstep(radius-span,radius+span,abs(x))) * min(1.,radius / span);
}
`;

export const CLUB_METAL = /* glsl */ `
  // Stagger the two rows of teeth by half of the pitch. On the open
  // tape the teeth follow the slope from the throat to the shoulder.
  float travel = vCut.y + .32 * abs(vCut.x);
  float spacing = max(.1, fwidth(travel));
  float fine = 1.-smoothstep(1.2,4.8,spacing);
  float side = smoothstep(-.55,.55,vCut.x);
  if (vCut.z < 6.5) {
    float link = cos(1.53 * travel + side * 3.14159);
    float ridge = max(.0,link);
    diffuseColor.rgb *= .85 + .63 * link * fine;
    metalCatch = .24 + .71 * ridge * ridge * fine;
  } else {
    metalCatch = 1.;
  }
`;

export const CLUB_FABRIC = /* glsl */ `
  // A close jersey neck, made separately from the nylon. Keep the
  // narrow ribs vertical as the front of the neck dips over the chest.
  vec2 mm = vCut.xy;
  vec2 pixel = fwidth(mm);
  float detail = 1.-smoothstep(1.8,8.,max(pixel.x,pixel.y));
  if (layer == 6.) {
    float rib = 1. - smoothstep(.175,.213,panel.y);
    float course = panel.y * 114.;
    float seam = seamCoverage(course-22.,.85,pixel.y);
    float knit = cos(1.73 * mm.x) * rib * (1.-smoothstep(.95,2.5,pixel.x));
    float marl = sin(15.*panel.x + 2.*panel.y) * .053;
    diffuseColor.rgb *= (1.+.14*knit-.36*seam+.13*rib+marl) * vec3(.99,.98,.94);
    warp += .16 * knit - .29 * seam;
  } else if (layer == 8. && vCut.z == 1.) {
    // The pale line follows the turned front edge, not the screen
    // silhouette. Roll the light over it into the line of topstitching.
    vec2 lapelMm = panel.xy * vec2(67.,156.);
    vec2 span = footprint * vec2(67.,156.);
    float selvedge = seamCoverage(lapelMm.x-4.1,1.22,span.x);
    float stitch = seamCoverage(lapelMm.x-9.,.72,span.x) * (.68+.32*sin(lapelMm.y*1.82));
    float edge = seamCoverage(lapelMm.y-5.,.95,span.y) * smoothstep(6.,14.,lapelMm.x);
    float ridge = seamCoverage(lapelMm.x-7.,1.3,span.x);
    float trim = max(selvedge,edge) * smoothstep(-.22,.22,panel.z) * detail;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.69,.596,.438)*vLook.x,.68*trim);
    diffuseColor.rgb *= 1. + (.18*ridge - .38*stitch) * detail;
    warp += .43*trim + (.36*ridge-.24*stitch)*detail;
  } else if (layer == 8. && vCut.z >= 3.) {
    bool raised = vCut.z == 3.;
    bool resting = vCut.z == 4.;
    // Knitted cuffs compress around the wrist. Gather three or four
    // darts below them, pinned to the seam as the loose cloth swings.
    if (raised || resting) {
      float h = raised ? panel.y*286. : (1.-panel.y)*551.;
      float width = raised ? 28. : 34.;
      float across = (panel.x-.5) * mix(86.,132.,smoothstep(width,width+26.,h));
      float gap = h-width;
      float hem = seamCoverage(gap,2.2,pixel.y);
      float binding = seamCoverage(gap-3.8,1.,pixel.y);
      float tuck = smoothstep(.0,7.,gap) * (1.-smoothstep(15.,64.,gap));
      float roll = across + (.11-.23*vLook.y)*gap + 2.6*sin(.057*gap+vLook.z*.46);
      float gather = tuck * sin(.25*roll + .74*sin(.11*roll));
      float cuff = 1. - smoothstep(-1.,1.,gap);
      float rib = sin(across*1.58) * (1.-smoothstep(.007,.031,footprint.x)) * cuff;
      float wool = seamCoverage(h-9.,1.7,pixel.y) + seamCoverage(h-15.,.96,pixel.y);
      vec3 piping = diffuseColor.r > .4 && diffuseColor.g > .26
        ? vec3(.082,.117,.155) : vec3(.72,.635,.49);
      diffuseColor.rgb = mix(diffuseColor.rgb,piping,.61*cuff*wool*detail);
      diffuseColor.rgb *= 1.-.18*cuff+detail*(.19*rib+.235*gather-.31*hem+.18*binding);
      warp = mix(warp,.21*rib,cuff)+detail*(1.25*gather-.68*hem+.41*binding);
    }
    // The stitched surface of a set-in stripe catches a sliver of light.
    if (clubSleeve) {
      float edge = abs(abs(mm.y-1265.)-25.) - 13.;
      float run = seamCoverage(edge,1.,pixel.y);
      float ridge = seamCoverage(edge-2.,1.2,pixel.y);
      diffuseColor.rgb *= 1.+(.23*ridge-.33*run)*detail;
      warp += (.28*ridge-.24*run)*detail;
    }
  }
`;

// Thin highlights on the rounded surfaces only. Keep the raised fibres
// readable through a moving pool of shop light without luminous seams.
export const CLUB_GLOSS = /* glsl */ `
if (metalCatch > 0.) {
  vec3 view = normalize(vViewPosition);
  float sharp = max(.0, dot(normal, normalize(view + vec3(-.54,.72,.43))));
  float highlight = pow(sharp,15.);
  vec3 sky = mix(vec3(.18,.196,.24),vec3(.055,.062,.093),walkNight);
  // Zinc teeth take the lamp's colour only where they face it. Spread along
  // the whole zip the same light read as a glowing orange cord.
  vec3 shop = vec3(.36,.27,.18) * vWalk.y;
  reflectedLight.indirectSpecular += metalCatch * (.07 + 1.25*highlight) * (sky+shop);
} else if (supporterCoat || (layer == 8. && vCut.z > 0.)) {
  float graze = 1.-abs(dot(normal,normalize(vViewPosition)));
  float glint = dot(normal,normalize(vec3(-.59,.66,.51)));
  float streak = smoothstep(.4,.93, glint);
  float folded = clamp(.64+.58*warp, .12,1.);
  vec3 sky = mix(vec3(.021,.022,.028),vec3(.006,.007,.009),walkNight);
  vec3 shop = vec3(.065,.039,.021) * vWalk.y;
  reflectedLight.indirectSpecular += (sky+shop)*folded*(.21+1.43*streak+.46*graze);
}
`;
