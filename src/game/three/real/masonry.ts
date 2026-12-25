/**
 * Earthen enclosure walls. The horizontal bands of the sujibei are
 * separate raised strips in open-ground.ts. Keep the same streak field
 * across them and the earth below. No mortar grid crosses the limewash.
 */
export const TSUIJI_GLSL = /* glsl */ `
vec2 clay = vMapUv * 3.;
vec2 footprint = fwidth(clay);
float splash = smoothstep(.26, .66, tsuijiNoise(clay * vec2(.47, .93) + 4.2));
float streak = tsuijiNoise(clay * vec2(3.72,.37) + 2.5);
float fine = 1. - smoothstep(.019,.087,footprint.x);
float drip = mix(.5,tsuijiNoise(clay * vec2(12.6, .83)),fine);
float run = smoothstep(.5,.84,.62 * streak + .38 * drip);
float damp = clamp((.12 + .49 * run + .21 * splash) * (.46 + .82 * tsuijiWet),0.,1.);
// Pale lime shows through on the high spots. Mineral staining and
// algae collect in the coarser pits, following the scan's own relief.
float grit = dot(sampledDiffuseColor.rgb, vec3(.3,.55,.15));
float pits = 1. - smoothstep(.72,1.07,grit);
float age = smoothstep(.24,.81,.37 * pits + .36 * splash + .27 * drip);
vec3 coat = clamp(mix(vec3(1.),sampledDiffuseColor.rgb,.76),.36,1.47);
coat *= 1. - vec3(.21,.154,.14) * age - vec3(.39,.33,.42) * damp;
coat += vec3(.046,.05,.061) * smoothstep(1.,1.35,grit) * (1. - damp);
diffuseColor.rgb *= coat;
`;

/**
 * Coordinates in metres down the pitch and along the eaves. Derive them from
 * the plane so the side slopes of a hip roof drain in the right direction too.
 * The caps and bargeboards retain the scan under a row of matching end tiles.
 */
export const ROOF_VERTEX = /* glsl */ `
vec3 tileN = normalize(mat3(modelMatrix) * objectNormal);
vec3 tileP = (modelMatrix * vec4(transformed, 1.)).xyz;
vec3 eave = vec3(-tileN.z, 0., tileN.x) / max(.001, length(tileN.xz));
vec3 downSlope = cross(tileN, eave);
vTile = vec3(dot(tileP, eave), dot(tileP, downSlope),
             smoothstep(.11, .24, length(tileN.xz)) * smoothstep(.35, .66, tileN.y));
vec3 tileEye = cameraPosition - tileP;
vRoofSight = vec2(dot(tileEye,downSlope),dot(tileEye,tileN));
`;

/** Rounded rolls cast a shallow shadow on the pan beside them. The overlap
 * catches the sun on its exposed edge. Fade the two directions separately
 * so a distant run of eaves still reads when individual rolls disappear. */
export const ROOF_GLSL = /* glsl */ `
// Match the nominal 300 x 240 mm rolls on the modelled eave strips.
vec2 tile = vTile.xy / vec2(.30, .24);
vec2 fw = max(fwidth(tile), vec2(.0001));
vec2 visibleTile = vTile.z * (1. - smoothstep(.15, .52, fw));
float roll = .5 + .5 * cos(6.2831853 * tile.x);
roll *= roll;
float lap = rcJoint(tile.y, 1., .084, fw.y);
float nose = rcJoint(tile.y + .095, 1., .10, fw.y);
float kiln = rcHash(floor(tile + vec2(.5, 0.))) - .5;
float crest = (roll - .375) * visibleTile.x;
float wear = vTile.z * rcFacade.x;
// From a driver's eye most of the roof is hidden. The end of each
// half-round tile projects beyond the fascia, continuing the same
// 300 mm rhythm as the courses directly above it.
float fascia = (1.-smoothstep(.04,.19,abs(dot(nonPerturbedNormal,viewMatrix[1].xyz))))
  * rcFacade.x * (1.-smoothstep(.19,.54,fw.x));
float lip = (roll-.375)*fascia;
// The nose stands 18 mm above the course below it. A viewer below
// the ridge sees the front edge project over the lower pan. Integrate
// that area with the lap so it tapers naturally with angle and pixel size.
float slope = max(vRoofSight.x,0.) / max(.01,vRoofSight.y);
float reach = min(.31, (.018/.24) * slope) * wear;
float front = max(0.,rcJoint(tile.y - .5*reach,1.,.084+reach,fw.y) - lap) * visibleTile.y;
float resolved = min(visibleTile.x,visibleTile.y);
float repair = smoothstep(.456,.50,kiln) * resolved * wear;
// The flat scan crosses the pans at a different angle. Bring its normal
// toward the pitch before applying the rounded roll and the overlap.
normal = normalize(mix(normal, nonPerturbedNormal, .86 * wear));
float height = (.032 + .022 * wear) * crest + visibleTile.y * (.006 * nose - .008 * lap)
  - .005 * front + .004 * kiln * resolved * wear + .021*lip;
vec3 relief = rcBump(-vViewPosition, normal, vec2(dFdx(height), dFdy(height)), faceDirection);
normal = normalize(mix(normal, relief, max(vTile.z,fascia)));
float glaze = clamp(.44 + .41 * crest + .24 * kiln * resolved + .24 * repair - .26 * front, 0., 1.);
diffuseColor.rgb *= 1. + .4 * crest + (.27 * nose - .59 * lap) * visibleTile.y
  + .42 * kiln * resolved;
diffuseColor.rgb *= mix(vec3(1.),vec3(.36,.39,.43),front) * (1. - vec3(.38,.31,.21) * repair);
diffuseColor.rgb *= mix(vec3(1.), vec3(1.28, 1.39, 1.54), vTile.z) * (1. - .19 * wet);
roughnessFactor = mix(roughnessFactor, .52 - .23 * glaze, vTile.z * .63);
roughnessFactor = mix(roughnessFactor, .21, wet * (.44 + .48 * glaze));
rcGlossOut = .04 + .095 * glaze * vTile.z + wet * (.22 + .23 * glaze);
diffuseColor.rgb *= 1.+.78*lip;
roughnessFactor = mix(roughnessFactor,.38-.17*wet,roll*fascia);
rcGlossOut += .12*roll*fascia;
if (wear > 0.) {
  // Rain follows the troughs. The shoulders shed water, leaving a trace
  // of lichen along sheltered lap joints and down a few runs of tiles.
  float valley = (1. - smoothstep(.01,.59,roll)) * visibleTile.x;
  float channel = rcNoise(vTile.xy * vec2(2.83,.52)) + .18 * lap * visibleTile.y;
  // Moisture persists below the rolled edge, especially on the older
  // runs. Broad stains survive after the individual moss clumps merge.
  float bloom = 0.;
  if (resolved > .0) {
    float clumps = rcNoise(vTile.xy*vec2(13.2,21.6)+4.37);
    bloom = (clumps-.5) * (1.-smoothstep(.035,.16,max(fw.x,fw.y)));
  }
  float growth = smoothstep(.52,.88,channel+.44*bloom) * valley * wear * (1.-repair);
  diffuseColor.rgb *= 1. + (.25 * crest - .09 * valley * wet) * wear;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.58,.72,.36)
    + vec3(.024,.031,.005) * (.83+bloom), growth);
  roughnessFactor = mix(roughnessFactor, .72, .87 * growth);
  rcGlossOut *= 1. - .71 * growth;
}
`;

/** Use the photographed stone's own irregular joints. The scan's packed
 * occlusion channel locates sheltered cracks, where moss and moisture remain
 * first. Larger patches of staining span several repeats of the stone. */
export const STONE_GLSL = /* glsl */ `
vec2 m = vMapUv * 3.55;
vec2 fw = fwidth(m);
float detailed = 1. - smoothstep(.045, .27, max(fw.x, fw.y));
float cavity = 1. - smoothstep(.54, .97, texelRoughness.r);
float rain = rcNoise(m * vec2(1.43, .32) + 4.2);
float mottling = rcNoise(m * .49) * .52 + .30 * rain + .18 * rcNoise(m * 5.7);
float moss = smoothstep(.54, .78, mottling + .24 * cavity) * detailed;
float damp = clamp(.25 * rain + .22 * moss + .42 * cavity + .65 * wet, 0., 1.);
diffuseColor.rgb *= (1.52 + .53 * (mottling - .5)) * (1. - .48 * cavity) * (1. - .36 * damp);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.61, .89, .48) + vec3(.008, .011, .003), moss);
roughnessFactor = mix(roughnessFactor, .29, wet * (.5 + .4 * rain) * (1. - .7 * moss));
rcGlossOut = (.02 + .30 * wet) * (1. - .76 * cavity) * (1. - .52 * moss);
`;
