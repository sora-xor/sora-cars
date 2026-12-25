import { ARCADE_LIGHT, WINDOW_DIRECTION, HORIZON_LIGHT, BOUNCE_SKIN, FIBRE_LIGHT, HAIR_TRANSMISSION, CORNEA_LAMP, PORTRAIT_LIGHT, SKIN_APERTURE, THROAT_SKIN, FACIAL_SHADE } from './portrait-light';
import { realThinWire } from './thin-wires';
import { fitSkin } from './skin-detail';
import { CLOTH_DYE, CLOTH_LIGHT, CLOTH_SURFACE } from './street-cloth';
import * as THREE from 'three';
import { RAINWEAR_FINISH } from '../period-city/rainwear';
import { fitLips } from './omokage';
import { SKIN_RELIEF } from './skin-relief';
import { irisStudy, skinRelief, streetPortraits, streetWardrobe } from './street-portraits';
import { CORNEA_REFLECTION, SPECTATOR_EYES } from './spectator-eyes';
import { CLUB_FABRIC, CLUB_GLOSS, CLUB_METAL, CLUB_PATTERN, CLUB_STITCH } from './club-blouson';

// Portraits 48–63. Offsets in pixels from the centre of each 256 × 384
// tile to the bridge of the nose, the eye line and the seam of the lips.
// Register the print in bind space so the profile still works in motion.
const LANDMARKS = /* glsl */ `
const vec3 landmarks[16] = vec3[16](
  vec3(5,-6,71), vec3(3,-4,74), vec3(2,-6,71), vec3(3,-4,75),
  vec3(6,-14,68), vec3(5,-14,68), vec3(1,-14,72), vec3(6,-14,73),
  vec3(1,-2,76), vec3(8,-5,77), vec3(5,-2,79), vec3(8,-1,79),
  vec3(7,1,79), vec3(3,-1,78), vec3(6,-4,75), vec3(8,-1,80)
);
`;
// Linear RGB, relative to the paint on the untextured head. Each pair
// of samples is 48 pixels either side of the nose and 38 above the lip.
// Use the same dye at the edge of the print and on the exposed skin.
const COMPLEXION = /* glsl */ `
const vec3 portraitBalance = vec3(1.14, 1.13, 1.12);
const vec3 complexionFit[16] = vec3[16](
  vec3(.884,1.003,1.209), vec3(.896,1.037,1.233), vec3(.849,.956,1.099), vec3(.841,.951,1.068),
  vec3(.863,.977,1.162), vec3(.939,1.108,1.322), vec3(.800,.874,.945), vec3(.749,.796,.855),
  vec3(.890,1.068,1.308), vec3(.944,1.152,1.438), vec3(.879,1.095,1.384), vec3(.917,1.123,1.377),
  vec3(.925,1.096,1.318), vec3(.986,1.225,1.466), vec3(.919,1.085,1.256), vec3(.855,.946,1.069)
);
`;
const PORTRAIT_FIT = /* glsl */ `
${LANDMARKS}
${COMPLEXION}
vec3 fitPortrait(vec3 p, int index) {
  vec3 mark = landmarks[index];
  float eyesToMouth = clamp((1.578 - p.y) / .068, 0., 1.);
  float y = mix(mark.y, mark.z, eyesToMouth) + (clamp(p.y, 1.51, 1.578) - p.y) * 1020.;
  return vec3(mark.x + p.x * 1100., y, p.z);
}
`;

// In a close-up a single shadow texel covers much of an eye. The rotating
// disk in the default PCF leaves a screen-space dot pattern across the skin.
// Keep the five filtered taps fixed in light space on this material only.
const walkerShadows = THREE.ShaderChunk.shadowmap_pars_fragment
  .replaceAll('interleavedGradientNoise( gl_FragCoord.xy ) * PI2', '0.0')
  .replace('shadowRadius * texelSize.x', 'min(shadowRadius, 2.0) * texelSize.x');

// Panel coordinates are laid out on the unposed model, including the inside
// and outside of each elbow. The colour and depth passes share the same pose.
const SURFACE = /* glsl */ `
#define SORA_GI_DIRECTION
${WINDOW_DIRECTION}
${ARCADE_LIGHT}
${FACIAL_SHADE}
${HORIZON_LIGHT}
uniform sampler2D irisSheet;
uniform float irisReady;
varying vec4 vEyeRight, vEyeUp;
uniform sampler2D kinuSkin;
uniform float kinuReady;
${CLUB_STITCH}
${LANDMARKS}
${COMPLEXION}
varying vec4 vTailoring;
varying vec3 vCut, vLook;
varying vec3 vDistrictLight;
uniform sampler2D streetSheet, wardrobeSheet, supporterFlag;
uniform float printReady, wardrobeReady;

// Left and right pupils on each portrait, measured from the centre of
// the original cell. The eye line and separation differ even within one
// casting row. Keep the eyelids, irises and corneal glints registered.
const vec4 pupils[16] = vec4[16](
  vec4(-30,-6,42,-6), vec4(-30,-3,38,-3), vec4(-32,-5,37,-5), vec4(-30,-2,36,-4),
  vec4(-31,-15,44,-14), vec4(-32,-15,43,-14), vec4(-36,-14,40,-14), vec4(-33,-14,43,-13),
  vec4(-31,-1,36,-2), vec4(-26,-5,42,-6), vec4(-30,-2,41,-2), vec4(-30,-2,43,-2),
  vec4(-27,1,40,0), vec4(-33,-2,37,-1), vec4(-29,-5,40,-4), vec4(-29,-1,42,-1)
);

// Median sample of the sixteen original swatches, in the sheet's encoded
// range. Reconstruct folds as a ratio to the dye on the individual outfit.
const float clothGrey[16] = float[16](
  .53,.20,.70,.31, .51,.20,.67,.31, .43,.26,.19,.59, .16,.14,.14,.30
);

// Vary the pigment across a lock, with a continuous value at the
// boundary between fibres. Each channel samples a different width.
vec3 hairPigment(vec3 cell) {
  vec3 p = fract(cell * vec3(.1737,.1951,.1321));
  p *= p + 19.19;
  return 2. * fract(p * (p + 7.3)) - 1.;
}
`;

// The light passed into RE_Direct already includes the street's shadows
// and the falloff of each shop lamp. Let a fraction of that light through
// the back of the cloth. Keep the usual light loop and spotlight guards.
const FLAG_LIGHT = /* glsl */ `
float flagTransmission = 0.;
float skinScatter = 0.;
vec3 fibreAxis = vec3(0.);
float fibreLight = 0.;
float eyeFilm = 0., ocularMask = 0.;
const vec3 skinRadius = vec3(.49,.32,.22);
void flagDirect(IncidentLight light, vec3 p, vec3 n, vec3 view, vec3 coat,
                PhysicalMaterial fabric, inout ReflectedLight reflected) {
  RE_Direct(light, p, n, view, coat, fabric, reflected);
  if (flagTransmission > 0.) {
    float back = max(-dot(n,light.direction), 0.);
    reflected.directDiffuse += flagTransmission * back * light.color * BRDF_Lambert(fabric.diffuseContribution);
  } else if (skinScatter > 0.) {
    // Average the diffuse cosine over a short interval on either side
    // of the light terminator. Red travels furthest under the skin.
    // Add only the difference from the standard direct-light term.
    vec3 gap = max(vec3(0.), skinRadius - abs(dot(n,light.direction)));
    vec3 wrap = (.25 / skinRadius) * gap * gap;
    reflected.directDiffuse += skinScatter * wrap * light.color * BRDF_Lambert(fabric.diffuseContribution);
    if (eyeFilm > 0.) {
      // The brightest point on the cornea tracks the *visible* source.
      // Light here already includes distance and the street shadow map.
      float alignment = max(0., dot(reflect(-light.direction, n), view));
      reflected.directSpecular += light.color * eyeFilm * (.43*pow(alignment, 436.) + .083*pow(alignment, 57.));
    }
  } else if (fibreLight > 0.) {
    // The two reflections on the hair shaft are offset by the tilt of
    // the cuticle. The warmer, deeper lobe is broader and less intense.
    vec3 halfRay = light.direction + view;
    float d = dot(fibreAxis, halfRay) * inversesqrt(max(1.e-6,dot(halfRay,halfRay)));
    float sheen = exp(-79. * (d - .068) * (d - .068));
    float body = exp(-26. * (d + .13) * (d + .13));
    vec3 lobes = vec3(.048,.047,.046) * sheen + vec3(.017,.011,.008) * body;
    reflected.directSpecular += light.color * lobes * fibreLight * smoothstep(-.18,.63,dot(n,light.direction));
    ${HAIR_TRANSMISSION}
  }
}
#undef RE_Direct
#define RE_Direct flagDirect
`;

const FINISH = /* glsl */ `
vec3 panel = vTailoring.xyz;
float layer = floor(vTailoring.w + .5);
float jawBlend = smoothstep(.0,.354,vTailoring.w - layer);
bool supporterCoat = layer == 17. || layer == 21. || layer == 22.;
bool clubSleeve = layer == 30.;
bool chevron = layer == 21., regatta = layer == 22.;
if (supporterCoat) layer = 0.;
if (clubSleeve) layer = 8.;
float warp = 0.;
float cavity = max(0., -1. - vWalk.x);
float hairCover = max(0., -1. - vCut.x);
float lockGloss = 1.;
float hairTrim = 0.;
float fibreTilt = 0.;
float looseGlint = 0.;
float nail = 0.;
float skinGloss = 0., skinFinish = 0., downLight = 0., noseTip = 0.;
vec3 midface = vec3(0.);
float metalCatch = 0.;
float glint = 0., lip = 0., tear = 0., irisFill = 0.;
float amberGlint = 0.;
vec2 irisPoint = vec2(0.);
vec3 corneaNormal = vec3(0.), streetReflection = vec3(0.);
float corneaWeight = 0.;
vec2 footprint = fwidth(panel.xy);
float depthFootprint = 1000. * fwidth(panel.z);
${RAINWEAR_FINISH}
if (layer == 16.) {
  // Keep the two-sided race artwork in the full sheet. Measure in metres
  // on the flat cut so the seam travels with the flag through each fold.
  vec2 cut = vec2(.52, .312);
  vec2 pixel = footprint * cut;
  float span = max(pixel.x, pixel.y);
  float detail = 1. - smoothstep(.004, .015, span);
  float hoist = panel.x * cut.x;
  float freeEdge = min((1. - panel.x) * cut.x, min(panel.y, 1. - panel.y) * cut.y);
  // The pole sleeve is wider than the turned hems on the three free
  // edges. A raised lip beside the stitch line catches the light.
  float fold = min(hoist - .023, freeEdge - .008);
  float aa = max(.0006, .55 * span);
  float doubled = detail * (1. - smoothstep(-aa, aa, fold));
  float stitch = detail * (1. - smoothstep(.0005, .0013 + aa, abs(fold)));
  float lip = detail * (1. - smoothstep(.0005, .002 + aa, abs(fold + .003)));
  // A running stitch, with the needle holes set into the cloth. Keep
  // the continuous seam as soon as the individual stitches disappear.
  float along = min(hoist - .023, (.52 - hoist) - .008) < min(panel.y, 1. - panel.y) * cut.y - .008
    ? panel.y * cut.y : hoist;
  float thread = stitch * (1. - smoothstep(.001, .0027, span)) * cos(along * 1142.);
  // Two narrow creases fan out from the load at either end of the
  // sleeve. They tighten on opposite strokes and die out at the fly.
  vec2 pull = vec2(.64, .43) + vec2(.13, -.11) * vCut.x;
  vec2 across = (vec2(panel.y, 1. - panel.y) - .065 - pull * panel.x) / (.019 + .064 * panel.x);
  float ridge = dot(across * exp(-across * across), vec2(1.15, -.93) + .43 * vCut.y);
  ridge *= smoothstep(.024, .045, hoist) * (1. - smoothstep(.09, .32, hoist))
    * (1. - smoothstep(.006, .022, span));
  // Sample only the uninterrupted twill to the right of the sleeve seam.
  // Its value modulates both dyes, leaving the white crest in register.
  float grain = 0.;
  if (wardrobeReady > .5 && detail > 0.) {
    vec2 extent = vec2(220., 132.);
    vec2 uv = (vec2(75., 694.) + extent * panel.xy) / 1254.;
    float level = log2(max(1., span * (extent.x / cut.x)));
    vec3 twill = textureLod(wardrobeSheet, uv, level).rgb;
    grain = detail * clamp(dot(twill, vec3(.21,.72,.07)) / clothGrey[8] - 1., -.39, .36);
  }
  vec3 dye = textureGrad(supporterFlag, panel.xy, dFdx(panel.xy), dFdy(panel.xy)).rgb;
  diffuseColor.rgb = dye * (1. + .58 * grain - .12 * doubled + .12 * lip - .21 * stitch + .16 * thread - .19 * abs(ridge));
  warp = .68 * grain + .19 * doubled + .13 * lip - .09 * stitch + .11 * thread + 1.62 * ridge;
  flagTransmission = .26 - .19 * doubled;
} else if (layer == 33.) {
  // The rolled sleeve covers the shaft right up to the button. Take its
  // colour from the hoist of the supplied flag, including on the reverse.
  float h = panel.y - 1.66;
  float aa = max(.0005, footprint.y * .5);
  float sleeve = smoothstep(-aa, aa, h);
  float turn = (1. - smoothstep(.002, .006 + aa, min(abs(h), abs(.312 - h)))) * min(1., .003 / aa);
  float grain = sin(23. * panel.x + 31. * h) * (1. - smoothstep(.045, .14, footprint.x));
  vec3 wrap = textureLod(supporterFlag, vec2(.019, .5), 0.).rgb;
  diffuseColor.rgb = mix(diffuseColor.rgb * (1. + .13 * grain), wrap * .81, sleeve) * (1. - .39 * turn);
} else if (layer == 18. || layer == 28.) {
  // The same club crest on the front panels of the cap and cotton
  // headband. Fade the print as the entire patch drops below two pixels.
  bool cap = layer == 18.;
  // Six crown panels meet under the button. Follow the cap's circular
  // section, so the paired lines of topstitching close towards the top.
  if (cap && max(footprint.x, footprint.y) < .21) {
    float u = panel.x * 2. - 1.;
    float seam = abs(u * (1.33333 * u * u - 1.));
    float width = max(.003, 1.5 * footprint.x);
    float stitch = 1. - smoothstep(.003,.008 + width,abs(seam - .026));
    float pip = .74 + .26 * sin(159. * panel.y) * (1. - smoothstep(.008,.027,footprint.y));
    float ridge = 1. - smoothstep(.002, .016 + width, seam);
    float thread = min(1.,.009 / width) * (.26 * stitch * pip - .41 * ridge);
    float fade = 1. - smoothstep(.05,.2,max(footprint.x,footprint.y));
    float grain = 0.;
    if (wardrobeReady > .5) {
      vec2 fabric = (vec2(75.,694.) + vec2(220.,132.) * panel.xy) / 1254.;
      float lod = clamp(log2(max(1., 173. * max(footprint.x,footprint.y))),0.,4.);
      grain = clamp(textureLod(wardrobeSheet, fabric, lod).g / clothGrey[8] - 1., -.56,.61);
    }
    // A stitched ventilation eyelet in each side panel, a little above
    // the badge. Roll the lip of the hole towards the sky.
    vec2 vent = vec2((abs(u) - .592) * 98., (panel.y - .323) * 111.);
    float radius = length(vent);
    float mm = max(.18,max(98. * footprint.x, 55.5 * footprint.y));
    float hole = 1.-smoothstep(1.6-mm,1.6+mm,radius);
    float binding = 1.-smoothstep(.35,1.3+mm,abs(radius-2.75));
    float rim = (.18 - .09*clamp(vent.y,-2.,2.)) * binding - .88*hole;
    diffuseColor.rgb *= 1. + fade * (thread + .65 * grain + rim * (1.-smoothstep(1.1,3.2,mm)));
  } else if (!cap && footprint.y < .5) {
    // The hachimaki is 45 mm high. Press the long edges under and
    // let the double stripe follow the gathering towards the knot.
    float x = panel.x * 2.-1.;
    float gather = smoothstep(.16,.85,abs(x));
    float mm = max(.15,22.5*footprint.y);
    float fold = gather * (1.7*sin(7.8*x+panel.z) + 1.25*sin(14.*x-1.));
    float height = (panel.y - .5) * 45.;
    float crease = abs(height - fold) - 4.5;
    float seam = abs(height + fold*.28) - 18.;
    float press = .12 * gather * (smoothstep(-2.,.2,crease) - smoothstep(.2,3.,crease))
      - .17 * (1.-smoothstep(.2,1.8+mm,abs(seam)));
    float ink = (1.-smoothstep(1.4-mm,1.4+mm,abs(abs(height-.63*fold)-11.)))
      * smoothstep(.20,.27,abs(x)) * (1.-smoothstep(1.5,6.,mm));
    vec3 line = diffuseColor.g < diffuseColor.r*.29 ? vec3(.67,.55,.44) : vec3(.46,.014,.009);
    float grain = 0.;
    if (wardrobeReady > .5) {
      vec2 cloth = (vec2(75.,694.) + vec2(220.,68.) * panel.xy) / 1254.;
      float lod = clamp(log2(max(1.,max(220.*footprint.x,68.*footprint.y))),0.,4.);
      grain = clamp(textureLod(wardrobeSheet,cloth,lod).g / clothGrey[8] - 1.,-.32,.32);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb,line,.84*ink)
      * (1. + (press + .44*grain) * (1.-smoothstep(2.,8.,mm)));
  }
  vec2 size = cap ? vec2(2.53, 2.18) : vec2(5.12, 1.88);
  vec2 printUV = (panel.xy - vec2(.5,cap ? .53 : .47)) * size;
  float extent = max(abs(printUV.x),abs(printUV.y));
  float pixel = max(footprint.x * size.x, footprint.y * size.y);
  if (panel.z > .7 && pixel < .83 && extent < .6) {
    float printMask = (1. - smoothstep(.43, .51, extent)) * (1. - smoothstep(.34,.83,pixel));
    vec3 thread = textureLod(supporterFlag, clamp(vec2(printUV.x,-printUV.y) + .5,0.,1.),
                              max(0., log2(max(.001,pixel) * 512.))).rgb;
    // Satin-stitched patch on the cap, absorbed ink on the cotton tie.
    if (cap) {
      float welt = (1.-smoothstep(.007,.022+pixel*.5,abs(extent-.47)))
        * (1.-smoothstep(.028,.13,pixel));
      thread *= 1. + .27*welt;
      diffuseColor.rgb *= 1.-.34*welt;
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, thread, (cap ? .93 : .84) * printMask);
  }
} else if (printReady > .5 && layer >= 48.) {
  // Fit the eyes and lips to the rounded face. Fade to the skin of the
  // temples before the ears, keeping the portrait clear of the nape.
  vec2 tile = vec2(mod(layer, 8.), floor(layer / 8.));
  vec2 local = clamp(panel.xy, vec2(-108., -117.), vec2(108., 117.));
  float level = clamp(log2(max(1., max(footprint.x,footprint.y) * .54)), 0., 4.);
  int index = int(layer) - 48;
  vec3 mark = landmarks[index];
  vec2 eye = local - (local.x < mark.x ? pupils[index].xy : pupils[index].zw);
  vec2 printAt = local;
  // Continue the print around the turn of the cheek. A frontal
  // projection alone smears each texel into a stripe near the ear.
  float wrapSide = smoothstep(47.,73.,abs(local.x - mark.x));
  printAt.x += sign(local.x - mark.x) * wrapSide * 136. * max(0., .089 - panel.z);
  float resolve = 1. - smoothstep(1.1,2.15,level);
  if (vWalk.x >= -.5 && resolve > 0. && abs(eye.x) < 20. && abs(eye.y) < 12.) {
    // The iris follows the last few degrees of the gaze, pinned at the
    // canthi. A shout lifts the cheek into the lower lid.
    float iris = (1. - smoothstep(5.,18.,abs(eye.x))) * (1. - smoothstep(2.,8.,abs(eye.y)));
    vec2 tracking = vLook.xy * iris * resolve;
    printAt -= tracking;
    printAt.y += .88 * vLook.z * resolve * smoothstep(-2.,5.,eye.y)
      * (1. - smoothstep(4.,12.,abs(eye.y))) * (1. - smoothstep(7.,20.,abs(eye.x)));
    // Small reflection from the bright side of the street. Filter its
    // coverage, then let the closing lid eclipse it.
    vec2 pupil = eye - tracking;
    vec2 dotAt = pupil + vec2(2.1,1.64);
    float area = .78 + .19 * dot(footprint,footprint);
    float openEye = resolve * (1. - smoothstep(.18,.62,vCut.y));
    glint = exp(-dot(dotAt,dotAt)/area) * openEye / area;
    // A cooler sky reflected across the cornea and a broken glancing
    // highlight where the tear film meets the lower eyelid.
    float lidArc = max(0., 1. - eye.x * eye.x / 242.);
    float openingHeight = abs(eye.y + .065 * sign(local.x - mark.x) * eye.x);
    eyeFilm = openEye * (1. - smoothstep(3.2*lidArc, 5.3*lidArc+.01, openingHeight))
      * (1. - smoothstep(4.,7.,length(pupil)));
    float lower = eye.y - 4.45 * lidArc + .065 * sign(local.x - mark.x) * eye.x;
    tear = openEye * lidArc * exp(-1.6 * lower * lower / area) * inversesqrt(area);
    irisFill = openEye * lidArc * (1. - smoothstep(2.7,5.9,abs(eye.y)))
      * (.58 + .42 * smoothstep(.5,5.,abs(pupil.x)));
  }
  vec2 mouth = local - mark.xz;
  // The photographed mouth is shut, with a dark line between the lips.
  // Roll that seam inside as the jaw opens. Sample the fleshy edges
  // on either side while the corners stay pinned to the same pixels.
  float opening = smoothstep(.04,.65,vLook.z) * resolve * (1. - smoothstep(15.,29.,abs(mouth.x)));
  printAt.y += sign(mouth.y) * (2.6 * opening) * (1. - smoothstep(.6,7.,abs(mouth.y)));
  vec2 uv = (tile + .5 + printAt / vec2(256., 384.)) * .125;
  vec4 skin = textureLod(streetSheet, uv, level);
  // On the four side parts, the photographed fringe can cross the
  // parting on the opposite side of the sculpt. Borrow just the bare
  // forehead colour from the other temple, keeping the real brows.
  float above = mark.y - local.y;
  if (index < 4 && above > 12. && above < 57. && skin.r < .32) {
    vec2 across = uv + vec2((mark.x - printAt.x) / 1024., 0.);
    vec3 bare = textureLod(streetSheet, across, level).rgb;
    float clear = smoothstep(12.,21.,above) * (1. - smoothstep(41.,57.,above))
      * (1. - smoothstep(53.,74.,abs(local.x - mark.x)));
    clear *= 1. - smoothstep(.14,.32,skin.r);
    skin.rgb = mix(skin.rgb, bare * .88, clear * smoothstep(.035,.18,bare.r - skin.r));
  }
  // The swept fringe on some swatches cuts across the modelled part.
  // Above the brows, continue a sample of bare forehead underneath the
  // cut. Hair coverage now comes from the individual locks and their cast.
  if (vCut.x < -.5 && above > 23.) {
    vec2 sampleAt = vec2(mark.x + .19*(local.x-mark.x),mark.y - 21.);
    vec2 baseUV = (tile + .5 + sampleAt / vec2(256.,384.)) * .125;
    vec3 baseSkin = textureLod(streetSheet,baseUV,max(level,1.)).rgb;
    baseSkin = mix(.41 * complexionFit[index] * vec3(1.,.49,.35),baseSkin,smoothstep(.16,.3,baseSkin.r));
    float fill = smoothstep(23.,36.,above) * (1. - smoothstep(51.,76.,abs(local.x-mark.x)));
    // Keep a smooth transition even where a photographed fringe
    // casts a midtone shadow well away from the actual locks.
    skin.rgb = mix(skin.rgb, baseSkin * .91, fill * (1. - .71*smoothstep(.19,.52,skin.r)));
  }
  if (resolve > 0.) {
    // Scatter over a few millimetres on cheeks and forehead. Retain
    // the high frequencies at the brows, nostrils and lip seam.
    vec3 soft = textureLod(streetSheet, uv, max(level,1.88)).rgb;
    vec3 delta = soft - skin.rgb;
    float brow = (1. - smoothstep(11.,21.,abs(eye.y + 6.))) * (1. - smoothstep(16.,27.,abs(eye.x)));
    float nose = (1. - smoothstep(5.,12.,abs(mouth.y + 28.))) * (1. - smoothstep(15.,28.,abs(mouth.x)));
    float features = max(max(nose,brow), (1. - smoothstep(4.,12.,abs(mouth.y))) * (1. - smoothstep(25.,36.,abs(mouth.x))));
    float amount = 1. - smoothstep(.002,.024,dot(delta,delta));
    float scatter = amount * (.39 + .24 * walkNight);
    // Reuse the difference between the two mip levels as a shallow
    // relief map. Keep lashes, nostrils and the lip seam out of it.
    float clearSkin = (1. - features) * amount * smoothstep(.15,.34,skin.r);
    warp = -5.1 * dot(delta, vec3(.24,.58,.18)) * clearSkin * resolve;
    float pixel = max(footprint.x,footprint.y);
    // The fine relief disappears before a face is a hundred pixels
    // across. Recover the much broader pigment variation separately,
    // preserving the original pattern as the finer pores filter away.
    float mottling = clearSkin * resolve * (1. - smoothstep(.72,2.8,pixel));
    if (mottling > .001) {
      vec3 broad = textureLod(streetSheet, uv, 3.25).rgb;
      vec3 variation = clamp(soft - broad, vec3(-.043), vec3(.043));
      skin.rgb += mottling * variation * vec3(.51,.74,.68);
      warp += mottling * dot(variation,vec3(.54,.77,.36));
    }
    vec2 bridge = (mouth + vec2(0.,39.)) / vec2(14.,34.);
    vec2 cheek = vec2(abs(mouth.x) - 42.,mouth.y + 47.) / vec2(21.,15.);
    skinGloss = resolve * (.92 * exp(-dot(bridge,bridge)) + .52 * exp(-dot(cheek,cheek))) * smoothstep(.13,.31,skin.r);
    skin.rgb = max(vec3(0.), skin.rgb + delta * vec3(.86,.69,.55) * mix(scatter,-.10,features) * resolve);
  }
  if (vWalk.x < -.5 && resolve > 0.) {
    vec2 headAt = local - mark.xy;
    headAt.x *= .90;
    headAt.y *= headAt.y < 0. ? 1. : 72.8/(mark.z-mark.y);
    midface = vec3(headAt, resolve * (1.-smoothstep(1.4,4.8,max(footprint.x,footprint.y))));
    float grain;
    // Keep the sculpted nostril clear of the study's second, slightly
    // offset opening. Likewise avoid projecting a different hairline.
    float nostril = 1.-smoothstep(.59,1.31,length((vec2(abs(headAt.x),headAt.y)-vec2(10.,43.))/vec2(10.,6.)));
    float forehead = 1.-smoothstep(28.,48.,-headAt.y);
    // The study and portrait have different lower lid folds. Leave
    // the lashes and fold to the moving lid, then fade in the study
    // on the cheekbone beyond the tear trough.
    float orbitX = abs(headAt.x)-31.52;
    float below = headAt.y+.074*orbitX+.013*orbitX*orbitX;
    float trough = smoothstep(3.9,7.,below)*(1.-smoothstep(9.,17.5,below))
      * (1.-smoothstep(12.,22.,abs(orbitX))) * smoothstep(.024,.067,panel.z);
    float transfer = smoothstep(.024,.067,panel.z) * forehead * (1.-nostril) * (1.-.86*trough);
    skin.rgb = skinDetail(skin.rgb,headAt,float(index),max(footprint.x,footprint.y),
      transfer, opening, grain);
    if (trough > .001) {
      // A shallow hollow receives scattered cheek light. The shadow
      // here is already in the portrait, as well as the contact bake.
      vec3 cheek = textureLod(streetSheet,uv+vec2(0.,10./3072.),1.8).rgb;
      float soften = trough*resolve;
      // The edge of the lower lid catches sky above a cooler hollow.
      // Measure along the lid curve so neither band crosses the lashes.
      float turn = below - 7.3;
      float lid = exp(-.39*turn*turn) * soften;
      float hollow = smoothstep(7.,11.,below) * soften;
      skin.rgb = mix(skin.rgb,cheek*vec3(.99,.95,.99),.56*soften);
      skin.rgb *= 1. - vec3(.079,.108,.044) * hollow;
      skinGloss += .23*lid;
      cavity *= 1.-.62*soften;
    }
    // Match the pigment on the tip to the adjacent bridge. The two
    // source photographs have different colour temperatures below
    // the tip. Preserve local brightness and the nostril openings.
    noseTip = 1.-smoothstep(.64,1.28,length((headAt-vec2(0.,37.))/vec2(19.,10.)));
    noseTip *= smoothstep(.07,.23,skin.r) * smoothstep(.024,.067,panel.z) * resolve;
    if (noseTip > .001) {
      vec3 bridge = textureLod(streetSheet,uv-vec2(0.,11./3072.),2.).rgb;
      vec3 luminance = vec3(.23,.67,.10);
      vec3 tint = bridge * dot(skin.rgb,luminance) / max(.046,dot(bridge,luminance));
      skin.rgb = mix(skin.rgb,tint,.84*noseTip);
      skinGloss *= 1.-.32*noseTip;
    }
    // A little warm blood shows through the wings, below the bridge.
    // Keep the pigment out of the openings and off the nasal ridge.
    vec2 ala = (vec2(abs(headAt.x),headAt.y)-vec2(11.,39.)) / vec2(7.5,7.);
    skin.rgb *= 1. + vec3(.086,-.06,-.102)*noseTip*exp(-dot(ala,ala));
    warp += .92*grain;
    skinGloss *= 1.+clamp(2.7*grain,-.72,.83);
  }
  ${SPECTATOR_EYES}
  // A more distant head without articulated lids still blinks on the
  // same clock. Borrow the skin from just below its own eyebrow.
  if (vWalk.x >= -.5 && vCut.y > .001 && level < 2.) {
    float dx = sign(local.x - mark.x) * eye.x / 18.;
    float radius = max(0.,1. - dx * dx);
    if (radius > .0 && abs(eye.y) < 11.) {
      float edgeY = (-9. + 15.5 * vCut.y) * radius - .55 * dx;
      float aa = max(1.,footprint.y * .66);
      float lash = 1. - smoothstep(.49, 1.35 + aa, abs(eye.y - edgeY));
      float fill = 1. - smoothstep(0.,aa,eye.y - edgeY);
      float mask = smoothstep(0.,.39,radius) * smoothstep(-11.,-6.,eye.y)
        * smoothstep(0.,.23,vCut.y) * (1. - smoothstep(1.15,2.,level));
      vec3 lid = textureLod(streetSheet, uv - vec2(0., (10. + .75 * eye.y) / 3072.),level).rgb;
      skin.rgb = mix(skin.rgb, mix(skin.rgb, lid * 1.11, fill) * (1. - .67 * lash), mask);
    }
  }
  // A broader blend at the cheek and below the chin prevents the
  // photographed jaw and the sculpted jaw from casting two shadows.
  float side = abs(panel.x - mark.x);
  float edge = smoothstep(.016, .083, panel.z) * (1. - smoothstep(51., 84., side));
  edge *= 1. - smoothstep(103., 125., panel.y);
  // The print includes part of the sitter’s own shadow near the ear.
  // Transition to the lit model before that strip reaches the cheek.
  if (vCut.x < -.5) edge *= 1. - smoothstep(54.,79.,abs(printAt.x-mark.x))
    * smoothstep(-9.,27.,panel.y);
  if (vCut.x < -.5) {
    // The printed jaw narrows earlier than the mesh on turned faces.
    // Bring the ink to zero along its arc before it meets the neck.
    float contour = length(vec2(abs(printAt.x-mark.x)/68.,max(0.,panel.y-mark.y)/121.));
    edge *= 1. - smoothstep(.88,1.065,contour) * smoothstep(54.,88.,panel.y);
  }
  // Let the photographed sideburns run behind the cut as far as the
  // front of the ear. The cheeks retain their shorter projection.
  // Follow the arc over the zygoma. X alone is almost constant here,
  // and projected the shadow of the sideburn in a square on the cheek.
  float rear = 1. - smoothstep(.011,.085,panel.z);
  float temple = smoothstep(48.,84.,side + 11.*rear)
    * (1. - smoothstep(-15.,38.,panel.y + 11. - 22.*rear));
  if (vCut.x < -.5) {
    // The contact bake includes the untrimmed tips of the hair. Fade
    // that occlusion below the locks where the ear is exposed.
    hairCover *= 1. - .71 * smoothstep(54.,75.,side) * smoothstep(-14.,17.,panel.y);
  }
  float hair = 1. - smoothstep(.063,.21,skin.r);
  if (vCut.x < -.5) {
    // Feather the printed sideburn into the small curls in front of
    // the ear. The exposed cheek below should stay clear of the print.
    edge *= 1. - .81 * temple * hair * smoothstep(-21.,14.,panel.y);
  } else {
    edge = max(edge, temple * hair * smoothstep(.008,.043,panel.z));
  }
  float fringe = max(temple, 1. - smoothstep(-28., -9., panel.y)) * hair;
  // Preserve the photographed wisps below the modelled fringe. Above
  // the brows they need to match the darker albedo of the cut itself.
  vec3 tone = skin.rgb * portraitBalance * (1. - .52 * fringe * (1. - .8*browGuard));
  // Preserve warmer colour over thin skin and a cooler hollow below
  // the eyes. Keep the glow clear of lashes, beard and stray hair.
  vec2 blush = (vec2(abs(mouth.x), mouth.y) - vec2(47.,-44.)) / vec2(23.,18.);
  tone *= 1. + vec3(.127,-.054,-.043) * exp(-dot(blush,blush)) * smoothstep(.18,.34,skin.r);
  if (vWalk.x >= -.5) tone += vec3(.042,.049,.062) * irisFill * smoothstep(.05,.39,skin.g);
  float bow = abs(mouth.x) / 29.;
  float parting = mouth.y + 1.3 * bow * bow;
  lip = (1. - smoothstep(4.,10.,abs(parting))) * (1. - smoothstep(.68,1.08,bow)) * resolve;
  tone *= 1. + vec3(.13,-.121,-.09) * lip;
  tone += vec3(.06,.018,.014) * opening * lip;
  lip *= smoothstep(.35,3.,parting) * (1. - smoothstep(3.8,7.,parting));
  diffuseColor.rgb = mix(diffuseColor.rgb * complexionFit[index] * portraitBalance, tone, skin.a * edge);
  skinGloss = max(skinGloss, .87 * lip) * skin.a * edge;
  ${SKIN_RELIEF}
  // The portrait's corners turn up. Transfer the lip contours about
  // that parting and keep the moving jaw and teeth in their own layers.
  float lipX = .78*mouth.x;
  diffuseColor.rgb = lipSurface(diffuseColor.rgb,vec2(lipX,parting+lipContact(lipX)),
    max(.78*footprint.x,footprint.y),float(index),opening,skin.a*edge,normalize(vViewPosition).xy);
  skinScatter = .8 * (1. - fringe);
  // Soft occlusion under the hairline, at the jaw and in the folds
  // beside the ears. Keep this in surface space through the head turn.
  float brow = 1. - smoothstep(-52., -16., panel.y);
  float jaw = smoothstep(90., 131., panel.y);
  diffuseColor.rgb *= 1. - .17 * temple - .34 * brow - .24 * jaw;
  float shadow = vCut.x < -.5 ? min(1.,1.41 * hairCover) : 1. - smoothstep(-.009,.023,vCut.x);
  diffuseColor.rgb *= 1. - vec3(.55,.65,.72) * cavity;
  skinGloss *= 1. - .68 * cavity;
  // A visor projects beyond the eyebrows. The diffuse penumbra on
  // the cheeks fades below the bridge of the nose, even at low sun.
  // Both shadows obscure the same upper hemisphere. Multiplying them
  // used to black out the eyes beneath the brim after dusk.
  diffuseColor.rgb *= 1. - max(.49 * shadow, (.42 - .16 * walkNight) * vCut.z);
  // The chin and throat live in separate meshes. At the join give
  // both the same unlit skin and a common penumbra under the jaw.
  vec3 joiningSkin = vec3(.292,.145,.107) * complexionFit[index] * portraitBalance;
  diffuseColor.rgb = mix(diffuseColor.rgb, joiningSkin, jawBlend);
  glint *= edge * skin.a * (1. - .54*shadow);
  eyeFilm *= edge * skin.a * (1. - .54*shadow);
} else if (printReady > .5 && (layer == 19. || layer == 20.)) {
  // The unobstructed cheek on portrait 48 supplies the fine mottling
  // of exposed skin. Portrait 53 leaves the entire ear uncovered.
  bool ear = layer == 20.;
  vec2 sampleAt = ear ? vec2(1316., 188.) + vec2(16., 52.) * panel.xy
    : vec2(73., 202.) + vec2(30., 41.) * panel.xy;
  float level = clamp(log2(max(1., length(footprint) * 23.)),0.,2.);
  vec3 complexion = textureLod(streetSheet, (sampleAt + vec2(0.,2304.)) / vec2(2048.,3072.), level).rgb;
  skinScatter = ear ? 1. : .73;
  if (!ear && vCut.y < 0.) {
    ${THROAT_SKIN}
  }
  // Leave the shadows in the concha to the raised cartilage. Retain
  // only the fine colour variation from the photographed ear.
  diffuseColor.rgb *= mix(vec3(1.), clamp(complexion / vec3(.492,.274,.241),.31,1.6), ear ? .21 : vCut.y < 0. ? .24 : .51);
  diffuseColor.rgb *= vLook;
  if (!ear && vCut.y < 0.)
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.292,.145,.107) * vLook, jawBlend);
  // The ear stores its translucency on the mesh. Use it in the colour
  // pass too, so the concha keeps its depth under the red shop lights.
  if (ear) {
    float thin = clamp(panel.z,0.,1.);
    skinScatter = .57 + .43 * thin;
    diffuseColor.rgb += vec3(.028,.013,.010) * thin * vLook;
    // The ear is a separate radial shell. Ease its attached edge into
    // the cheek and use the face's 48 mm pore repeat in the resting pinna.
    vec2 pinna = (panel.xy-.5)/vec2(.468,-.49);
    float root = smoothstep(.33,.78,pinna.x) * (1.-smoothstep(.29,.74,pinna.y));
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.309,.151,.111)*vLook,.56*root);
    float earPixel = max(footprint.x*34.,footprint.y*63.);
    if (kinuReady > .5 && earPixel < 1.25) {
      vec2 mm = pinna*vec2(16.6,31.2);
      vec2 st = (mm + vec2(.73,-.41)*sin(.24*mm.yx))/48.+vec2(.743,.26);
      float lod = log2(max(1.,earPixel*13.));
      vec3 pores = textureLod(kinuSkin,st,lod).rgb-vec3(.488,.523,.45);
      float amount = 1.-smoothstep(.29,1.25,earPixel);
      warp += 1.15*amount*pores.r;
      diffuseColor.rgb *= 1.+amount*(pores.g*vec3(.44,.58,.62)+.53*pores.r);
      float film = amount*(pores.b+.24*pores.r);
      skinGloss = max(0.,(.27+.46*thin)*amount+.86*film);
      skinFinish = -.36*film;
    }
  }
  if (layer == 19. && panel.z > 1.5) {
    // Roll the cuticle and folds around each finger in bind space. Fade
    // millimetre features before they become speckles in a moving crowd.
    bool thumb = panel.z > 4.5;
    float outer = panel.z - (thumb ? 6. : 3.);
    float u = panel.x, v = 2. * panel.y - 1.;
    float pixel = max(footprint.x, .24 * footprint.y);
    float closeUp = (1. - smoothstep(.012,.074,pixel)) * smoothstep(.32,.69,outer);
    vec2 bed = abs(vec2((u - .846) / (thumb ? .104 : .085), v / .57));
    float rim = dot(bed * bed, bed);
    float fold = (1. - smoothstep(.6,1.7,rim)) * closeUp;
    nail = (1. - smoothstep(.57,1.05,rim)) * closeUp;
    float tip = smoothstep(.891,.928,u) * nail;
    float joint = u - .021 * v * v + .009 * v + .006 * sin(.32 * vCut.y + 2. * v);
    float crease = abs(joint - (thumb ? .623 : .692));
    if (!thumb) crease = min(crease, abs(joint - .327));
    float flush = (1. - smoothstep(.01,.102,crease)) * max(0.,outer);
    float line = (1. - smoothstep(.002,.014,crease)) * closeUp;
    line += .56 * (1. - smoothstep(.002,.008,abs(crease - .021 + .012 * v))) * closeUp;
    line *= 1. - smoothstep(.27,.84,abs(v));
    diffuseColor.rgb *= 1. + vec3(.029,-.04,-.072) * flush;
    diffuseColor.rgb *= 1. - .26 * (fold - nail) - .265 * line;
    diffuseColor.rgb *= 1. + vec3(.105,.174,.203) * nail + vec3(.28,.34,.29) * tip;
    diffuseColor.rgb *= 1. - .17 * smoothstep(.49,.95,abs(v)) * (thumb ? .44 : 1.);
    skinGloss = .48 * closeUp * flush * (1. - nail);
    skinScatter = 1. - .75 * nail;
    warp = .52 * nail - .18 * fold - .19 * line;
  } else if (layer == 19. && vCut.y > 0.) {
    // Where the wrist clears the cuff, flexion creases face the palm.
    // On the back of the hand the tendons fan out towards the knuckles.
    float x = vCut.x, h = vCut.y - 43.;
    float detail = 1. - smoothstep(.025,.088,footprint.y);
    float bend = h + .004 * x * x + .12 * x;
    float fold = min(abs(bend), abs(bend - 4. + .13 * x + .6 * sin(.21 * x)));
    float crease = (1. - smoothstep(.08,.77,fold)) * smoothstep(.45,.99,panel.z) * detail;
    float fan = x - .15 * h;
    float tendon = min(abs(fan + 6. + .11 * h),abs(fan - 4. - .08 * h));
    float ridge = (1. - smoothstep(.5,5.,tendon)) * smoothstep(.05,.6,-panel.z)
      * (1. - smoothstep(20.,55.,abs(h - 34.)));
    diffuseColor.rgb *= 1. - .14 * crease + .089 * ridge;
    warp = .72 * ridge - .086 * crease;
  }
} else if (layer >= 12. && layer < 16. && panel.z < -.99) {
  // Each section has its own width, taper and comb. Filter the finer
  // flyaways before their contrast can flicker on a moving head.
  float seed = fract(-panel.z);
  float u = panel.x + .027 * sin(5. * panel.y + 17. * seed + panel.x);
  float blur = max(.001, footprint.x + .14 * footprint.y);
  float wave = sin(u * (22. + 16. * seed) + 5. * seed);
  float fibres = sin(u * 92. + .87 * wave + 13. * seed);
  float brush = .23 * wave * (1. - smoothstep(.064,.19,blur)) +
                .27 * fibres * (1. - smoothstep(.021,.068,blur));
  float thick = (1. - smoothstep(.37,.5,abs(panel.x - .5))) * (1. - smoothstep(.07,.24,blur));
  float taper = smoothstep(0.,.38,panel.y) * (1. - smoothstep(.76,1.,panel.y));
  diffuseColor.rgb *= .94 + brush + .23 * thick;
  float feather = smoothstep(.01,.33, .5 - abs(u - .5));
  float sheenBreak = .77 + .23 * sin(19. * u + 12. * panel.y + 37. * seed);
  lockGloss = (.33 + .24 * taper + .13 * thick) * (1. + 1.26 * brush) * sheenBreak * (.4 + .6 * feather);
  fibreTilt = brush * .086;
  warp = .31 * brush + .28 * thick;
} else if (layer == -1. && vCut.z > 5.5) {
  ${CLUB_METAL}
} else if (wardrobeReady > .5 && layer >= 0. && layer < 16.) {
  // The front and back are different panels of the same coat. The seam
  // is under the arm. Avoid derivative spikes at the join and between
  // hair locks by selecting the mip from the unwrapped pattern.
  bool cloth = layer < 12.;
  float join = layer < 4. ? smoothstep(.035, .45, abs(panel.z)) : 1.;
  if (layer < 4. && panel.z < 0.) layer += 4.;
  vec2 tile = vec2(mod(layer,4.), floor(layer / 4.));
  float level = clamp(log2(max(1., max(footprint.x, footprint.y) * (cloth ? 221. : 174.))), 0., 4.);
  vec2 local = mix(vec2(.045, .072), vec2(.955, .90), clamp(panel.xy, 0., 1.));
  // Sample the uninterrupted jersey under the ribbing and a small
  // section of twill on the lapels. Save the long folds for the arm.
  if (layer == 6. && vCut.z == 2.) local = vec2(.31,.29)+panel.xy*vec2(.38,.39);
  if (layer == 8. && vCut.z == 1.) local = vec2(.33,.19)+panel.xy*vec2(.37,.34);
  vec2 uv = (tile + local) * .25;
  vec3 weave = textureLod(wardrobeSheet, uv, level).rgb;
  float base = clothGrey[int(layer)];
  float response = dot(weave, vec3(.21,.72,.07)) / base;
  if (supporterCoat && layer == 0.) {
    // The real raised welts replace the photographed pockets. Continue
    // the nylon from the matching plain back panel around their cut.
    float flank = smoothstep(.058,.157,abs(panel.x-.5)) * smoothstep(.388,.545,panel.y);
    vec3 reverse = textureLod(wardrobeSheet, uv+vec2(0.,.25), level).rgb;
    response = mix(response,dot(reverse,vec3(.21,.72,.07))/clothGrey[4],flank);
    // The photographed coat was lit on a table, and its broad crumples are
    // shade, not dye. As albedo they turned plain nylon into camouflage.
    // Keep the yarn and the sharp creases; the body's own folds take the light.
    float table = dot(textureLod(wardrobeSheet, uv, max(level,3.1)).rgb,vec3(.21,.72,.07)) / base;
    float crease = (response - table) / max(.32,table);
    response = 1. + clamp(.62*crease,-.17,.14) + clamp(.12*(table-1.),-.05,.05);
  }
  ${CLOTH_DYE}
  // The windcheater's sleeve is the same nylon as its body: no dye in the table-top folds.
  if (clubSleeve) response = 1. + .3 * (response - 1.);
  float amount = join * (1. - .40 * smoothstep(2.8,4.,level));
  float rel = clamp(response, .24, 2.12);
  float contrast = cloth ? (layer == 8. || layer == 9. ? .88 : 1.42) : 1.55;
  // The sculpted locks already carry shading along both margins.
  // Keep the photographed grain and suppress broad repeated light bands.
  if (!cloth && panel.z >= 1.75) contrast = .23;
  diffuseColor.rgb *= mix(1., pow(rel, contrast), amount);
  if (supporterCoat) {
    // Piping follows the yoke and leaves the zip exposed at the front.
    float width = max(.001, footprint.y);
    float edge = chevron ? .376 - .43 * abs(panel.x - .5) : regatta ? .332 : .197;
    vec3 yoke = regatta ? vec3(.035,.07,.115) : vec3(.66,.62,.53);
    if (chevron || regatta) {
      float sewn = 1. - smoothstep(edge - width, edge + width, panel.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, yoke * rel * vLook.x, .89 * sewn);
    }
    float tape = 1. - smoothstep(.009, .009 + width, abs(panel.y - edge - .023) + .5 * width);
    float gap = panel.z > 0. ? smoothstep(.015, .039, abs(panel.x - .5)) : 1.;
    float piping = seamCoverage((panel.y-edge)*584.,1.35,width*584.);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.69,.64,.56) * rel * vLook.x, tape * gap * .79);
    diffuseColor.rgb *= 1.-.32*piping;
  }
  if (supporterCoat && panel.z > .55) {
    vec2 badge = (panel.xy - vec2(.275,chevron || regatta ? .414 : .29)) * vec2(4.41,-11.6) + .5;
    // Mitre the embroidered border. The old artwork used the same
    // mip as the entire coat, blurring a crest even at arm's length.
    vec2 margin = (abs(badge-.5)-.48) * vec2(89.,50.);
    float outer = max(margin.x,margin.y);
    float pixel = max(footprint.x*392.,footprint.y*584.);
    float coverage = 1.-smoothstep(-.61*pixel,.61*pixel+.01,outer);
    float welt = seamCoverage(outer+1.7,1.22,pixel);
    float stitch = sin(1.93*(vCut.x+vCut.y)) * (1.-smoothstep(.8,2.,pixel));
    float lod = max(0.,log2(max(1.,pixel*8.)));
    vec3 ink = textureLod(supporterFlag, clamp(badge, 0., 1.), lod).rgb;
    ink = mix(ink,vec3(.81,.68,.45)*(.88+.12*stitch),welt*.87);
    diffuseColor.rgb = mix(diffuseColor.rgb, ink * rel * vLook.x, coverage * .94);
  }
  if (clubSleeve) {
    // Two contrasting bands on the upper arm. Keep both edges of
    // each stripe subpixel-filtered through the wave.
    float band = abs(abs(panel.z - 1.265) - .025);
    float span = max(.001,.5 * fwidth(panel.z));
    float tape = (1. - smoothstep(.013 - span,.013 + span,band)) * min(1.,.013 / span);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.71,.672,.59) * rel * vLook.x,tape * .8);
  }
  // Catch light on polished hair and worn denim without brightening
  // shaded fabric or rim-lighting the entire outline.
  if (!cloth) {
    if (panel.z >= 1.75) {
      // Nagisa spans .0035 U/mm along each lifted row, roughly half
      // that on the scalp. Keep the grain flowing along the comb all
      // the way through the tips, filtering each width independently.
      float scaleU = panel.z < 2.5 ? 2. : 1.;
      // Give neighbouring shafts a shared sweep, then let the finer
      // groups drift across it. One phase per lock also staggers the
      // narrow reflection along the sweeps beside and behind the ear.
      float wave = sin(6.4*panel.y + 31.*panel.x);
      float turn = sin(11.*panel.y + 81.*panel.x + 1.17*wave);
      float lay = scaleU * (panel.x + .0033*wave + .00116*turn
        + .00026 * sin(21.*panel.y - 212.*panel.x + turn));
      float span = scaleU * (.82 * footprint.x + .022 * footprint.y);
      vec3 density = vec3(153.,421.,834.);
      vec3 cell = lay * density;
      vec3 f = fract(cell);
      vec3 grain = mix(hairPigment(floor(cell)),hairPigment(floor(cell) + 1.),f*f*(3.-2.*f));
      grain *= 1. - smoothstep(vec3(.42),vec3(1.23),density * span);
      // The cuticle catches a narrow streak. Uneven spacing and staggered
      // endings keep the individual fibres visible through the broad wave.
      float arc = 1819. * lay + 1.42 * grain.x + .94 * sin(4. * panel.y + 83. * panel.x + turn);
      float line = cos(arc) * (1. - smoothstep(.0011,.0022,span));
      float thread = cos(3147. * lay - .74 * grain.y - 1.6 * panel.y)
        * (1. - smoothstep(.00055,.00125,span));
      float tip = smoothstep(.64,1.,panel.y + .13 * grain.x);
      // Lower layers carry soft variations in dye. Hard, equally spaced
      // highlights here look engraved under the loose strands.
      float silk = dot(grain,vec3(.13,.26,.29)) + .15 * line + .17 * thread;
      // Finer groups inside the broad waves. Filter each width
      // independently to keep the glints quiet during a head turn.
      vec3 widths = vec3(823.,1393.,2071.);
      vec3 fine = widths * (lay + .00021*grain.x + .00012*thread);
      vec3 blend = fract(fine);
      vec3 shafts = mix(hairPigment(floor(fine)),hairPigment(floor(fine)+1.),
        blend*blend*(3.-2.*blend));
      shafts *= 1. - smoothstep(vec3(.36),vec3(1.07),widths*span);
      silk += dot(shafts,vec3(.48,.45,.36));
      // Irregular groups of short shafts crossing the broad window streak.
      // Vary their visible length along the curve and filter out the
      // narrow reflection before a group contracts below a single pixel.
      float points = dot(shafts,vec3(.32,.56,.49)) + .18*thread;
      float curl = sin(9.4*panel.y+54.*panel.x+.94*grain.y);
      looseGlint = smoothstep(.17,.91,points+.18*curl)
        * (1.-smoothstep(.00042,.0012,span)) * smoothstep(.03,.29,panel.y);
      silk += .17*points;
      float crest = smoothstep(3.,4.,panel.z);
      float loose = step(4.5,panel.z);
      // The last rows of the foundation roll back into the cut. Their
      // cross section is visible under the pageboy and at the temple.
      // Keep texture on the upper surface and diffuse it inside the roll.
      float rollUnder = panel.z < 2.5 ? smoothstep(.855,.949,panel.y) : 0.;
      if (panel.z < 2.5) {
        // Separate the dark roots in small, unequal bunches. The finer
        // comb grain disappears near the part where U converges. Keep a
        // coarser flow there and let its shadows run into the raised rows.
        float along = 67.*lay + .28*sin(6.*panel.y+22.*lay) + .17*grain.x;
        float band = fract(along);
        float clump = mix(hairPigment(vec3(floor(along))).x,
          hairPigment(vec3(floor(along)+1.)).x,band*band*(3.-2.*band));
        float roots = (1.-smoothstep(.27,.81,panel.y))*(1.-smoothstep(.005,.015,span));
        float split = smoothstep(.24,.81,clump-.24*grain.y+.15*line);
        silk += roots*(.24*clump+.19*grain.x-.48*split);
        looseGlint *= 1.-.72*split*roots;
      }
      silk *= 1. - .88 * rollUnder;
      // The broad inner rim can peek through behind the finer points.
      // Break up its edge in comb space. Keep the chignon, temple loops
      // and Kinu's individual shafts intact as the head moves.
      if (panel.y > .62 && panel.z < 4.5) {
        float closeUp = 1. - smoothstep(.0027,.0078,span);
        float part = smoothstep(-.61,.62,-.61*grain.y - .29*grain.x - .31*line - .24*shafts.x);
        if (panel.z < 2.5) {
          float brow = smoothstep(.04,.51,vCut.z);
          // Beyond .934 the cap turns abruptly underneath the comb.
          // Keep a broken line of strand-scale tips ahead of that fold.
          float stepBack = .075 + .019*(1.+grain.x) + .014*(1.+grain.y)
            + .018*(1.+shafts.y) + .015*(1.+shafts.z);
          hairTrim = panel.y + closeUp * smoothstep(.0,.72,brow) * stepBack;
        } else {
          // A shallow split between neighbouring fibres runs further
          // up each margin than through the middle of the swept lock.
          float split = closeUp * smoothstep(.62,.92,panel.y);
          float margin = (4. - panel.z) + split * (.084 + .39*part + .08*shafts.y + .08*shafts.z);
          hairTrim = max(margin, panel.y + split * (.012 + .082*part));
        }
      }
      if (vCut.z < -.5 && panel.z < 4.5) {
        // Disperse the root of each broad lock into the comb below.
        // Let the fine highlights begin at slightly different heights.
        float root = (1.-smoothstep(.03,.43,panel.y))*(1.-smoothstep(.0014,.0048,span));
        float width = .27 + .104*grain.y + .133*shafts.x + .116*shafts.y;
        hairTrim = max(hairTrim,4.-panel.z+root*width);
        silk *= 1.-.55*root;
        // The wide salon lock is a folded ribbon. Break up its exposed
        // banks between root and tip so a straight edge cannot run all
        // the way through a highlight. Keep the supporting crest intact.
        float visible = 1.-smoothstep(.0011,.0041,span);
        float gaps = smoothstep(-.37,.7,.45*line+.31*thread+.52*shafts.x+.46*shafts.y);
        float ends = smoothstep(.38,.92,panel.y);
        float edge = visible*(.04+.18*ends+(.24+.16*ends)*gaps);
        hairTrim = max(hairTrim,4.-panel.z+edge);
        // Lower fibres are shaded by their neighbours. Only the free
        // edge of the raised bank gets the narrow cuticle reflection.
        float trough = visible*(1.-smoothstep(3.,3.76,panel.z));
        silk -= .19*trough;
        looseGlint *= 1.-.78*trough;
        // The small bundles have different cuticle angles. Break up
        // the broad reflection along them, tapering into the solid root.
        float comb = (.46*line+.32*thread+.42*shafts.x+.31*shafts.y);
        float gapsInComb = (.47 + .53*ends) * visible;
        silk += .29 * comb * gapsInComb;
        looseGlint *= 1. + clamp(.86*comb,-.71,.83) * gapsInComb;
      }
      // Stagger the fine ends against the helix. On the tied bob the
      // sweep passes behind the ear, including its broader sections.
      if (vCut.z < -.5 && (loose > .5 || vCut.z < -1.5)
          && vCut.y > .0035 + .0025 * sin(619. * panel.x)) hairTrim = 2.;
      fibreTilt = dot(grain,vec3(.022,.041,.031)) + .018 * line;
      fibreTilt += .055 * shafts.x + .032*shafts.y + .045*turn;
      fibreTilt *= 1. - .88 * rollUnder;
      lockGloss = (.51 + .058 * crest + .12 * loose) * clamp(.94 + 1.04 * silk,.35,1.53)
        * (1. + .07 * (rel - 1.) - .14 * tip) * (1. - .28 * rollUnder);
      // Silvering is interspersed at shaft scale. Temper the contrast
      // between neighbouring tinted locks before adding the fine dye.
      if (layer == 15.) {
        float silverBalance = clamp(.105 / max(.014,diffuseColor.r),.35,2.9);
        diffuseColor.rgb *= mix(1.,sqrt(silverBalance),.72 - .47 * loose);
      }
      // Individual shafts are thin enough to transmit a little of
      // the warm backlight at their extremities.
      if (panel.z > 5.5) {
        // Reuse the vacant eye frame for the signed cross section of a
        // filament. Its original width falls away towards each point even
        // when the rasteriser needs a little extra coverage at close range.
        float rim = smoothstep(.24,1.,abs(vEyeRight.x));
        float thin = 1.-smoothstep(.08,.37,vEyeRight.y);
        float end = smoothstep(.56,.99,panel.y);
        float taper = max(end,thin*.76);
        // The comb texture lies on the banks beneath these shafts.
        // Repeating its highlights across a single fine hair breaks
        // the shaft into bright dashes. Follow its posed tangent and
        // roll the highlight across its round, tapering section.
        float root = 1.-smoothstep(.02,.24,panel.y);
        fibreTilt = .26*fibreTilt + .038*vEyeRight.x;
        silk *= .33;
        looseGlint *= .28;
        lockGloss = mix(lockGloss,.66,.62) * (1.-.12*taper-.26*rim-.23*root);
        diffuseColor.rgb *= 1.+.49*taper+.19*rim-.13*root;
      }
      diffuseColor.rgb *= vec3(.98,.84,.73) * max(.5,.98 + .48 * silk);
    } else {
      float lock = panel.x + .023 * sin(8. * panel.y + 13. * panel.x);
      float fine = 1. - smoothstep(.002,.009,footprint.x + .24 * footprint.y);
      float strands = 1. + fine * (.3 * sin(373. * lock) + .22 * sin(619. * lock + 6. * panel.y));
      float combed = 1. + (.22 * sin(89. * lock + 5. * panel.y) + .18 * sin(154. * lock))
        * (1. - smoothstep(.009,.028,footprint.x));
      diffuseColor.rgb += vec3(.02,.018,.016) * amount * smoothstep(.96, 2.15, response) * strands;
      lockGloss = mix(.43,1.23,smoothstep(.57,1.71,response)) * strands * combed;
    }
    // Carry the photographed locks on the forehead over the cut and
    // blend into the combed swatch on the crown and back of the head.
    if (vCut.z > .01 && printReady > .5) {
      vec4 locks = textureLod(streetSheet, vCut.xy, level);
      float dark = 1. - smoothstep(.045,.18,locks.r);
      float strength = panel.z >= 1.75 ? .26 * (1. - smoothstep(3.,5.,panel.z)) : 1.;
      diffuseColor.rgb = mix(diffuseColor.rgb, locks.rgb * .68, dark * locks.a * vCut.z * strength);
    }
  } else if (layer == 3. || layer == 7.) {
    diffuseColor.rgb += vec3(.043,.039,.031) * max(0., response - 1.2) * amount;
  }
  warp = (rel - 1.) * amount * (1. - smoothstep(2.5, 4., level)) * (cloth ? 1. : panel.z >= 1.75 ? .033 : .33);
  if ((layer == 8. || layer == 6.) && vCut.z > 0.) {
    ${CLUB_FABRIC}
  }
}
${CLOTH_SURFACE}
`;

const FOLDS = /* glsl */ `
// Texture slopes in the tangent plane of the moving cloth. Restrict
// the relief to visible folds, retaining the silhouette in the depth pass.
vec3 dxTailor = dFdx(-vViewPosition), dyTailor = dFdy(-vViewPosition);
vec3 tx = cross(dyTailor, normal), ty = cross(normal, dxTailor);
// The gradient of U is perpendicular to each flowing lock. Keep the
// direction root-to-tip even on a mirrored supporter or a turned ribbon.
vec3 along = dxTailor * dFdy(panel.x) - dyTailor * dFdx(panel.x);
float flow = dFdx(panel.y) * dFdy(panel.x) - dFdy(panel.y) * dFdx(panel.x);
vec3 vWindowLight = vDistrictLight;
${CORNEA_REFLECTION}
if (layer >= 12. && layer < 16. && (panel.z >= 1.75 || panel.z < -.99)) {
  fibreAxis = along * sign(flow) * inversesqrt(max(1.e-16,dot(along,along)));
  if (panel.z >= 1.75 && dot(vLook,vLook) > .04) {
    // Blend back some of the deformed tip direction in motion.
    vec3 tangent = normalize(vLook);
    float continuity = smoothstep(.0,.82,dot(tangent,fibreAxis));
    fibreAxis = normalize(mix(tangent,fibreAxis,.13*continuity));
  }
  // Vary the cuticle angle across each lock, shifting reflected light
  // with the head instead of painting a stationary highlight.
  fibreAxis = fibreAxis * (1. - .5 * fibreTilt * fibreTilt) + normal * fibreTilt;
  fibreLight = dot(fibreAxis,fibreAxis) * (1. - smoothstep(.52,.8,vWalk.x) * .76);
}
float area = dot(dxTailor, tx);
vec3 relief = (dFdx(warp) * tx + dFdy(warp) * ty) * sign(area) / max(1.e-8, abs(area));
// The nose, cheekbone and lower lip hold a thinner highlight than
// the surrounding skin. Keep the relief below a tenth of a millimetre.
roughnessFactor -= .17 * skinGloss + .26 * eyeFilm - skinFinish;
roughnessFactor = mix(roughnessFactor,.208,corneaWeight);
if (supporterCoat || (layer == 8. && vCut.z > 0.)) roughnessFactor -= clamp(.149+.105*warp,.041,.24);
if (layer >= 48.) normal = normalize(normal - .00009 * relief * inversesqrt(1. + .000003 * dot(relief,relief)));
if (layer == 19.) normal = normalize(normal - .00031 * relief * inversesqrt(1. + .000002 * dot(relief,relief)));
if (layer == 20.) normal = normalize(normal - .000105 * relief * inversesqrt(1. + .000002 * dot(relief,relief)));
if (woven) {
  // The sewn panels carry the full fold and cast its shadow. Only give
  // the dye and weave submillimetre relief. Foreshortening can collapse
  // the texture gradient against the interpolated normal at an elbow.
  vec3 surface = cross(dxTailor,dyTailor);
  float agreement = abs(area) * inversesqrt(max(1.e-20,dot(surface,surface)));
  float threadHeight = mix(.00045,.00081,nap) * smoothstep(.18,.75,agreement);
  normal = normalize(normal - relief * (threadHeight * inversesqrt(1. + .00009 * dot(relief,relief))));
} else if (layer >= 0. && layer <= 16.) {
  normal = normalize(normal - relief * (.0024 * inversesqrt(1. + .00005 * dot(relief,relief))));
}
`;

const SCATTER = /* glsl */ `
// Use the incident direction collected by the diffuse lighting pass.
// Evaluate it on the posed surface, including the fine normal relief.
vec3 nearby = mat3(viewMatrix) * soraGiDirection;
vWindowLight = windowDirection(vDistrictLight,nearby);
float resolvedSpill = max(0.,dot(normal,vWindowLight));
vec3 openingRay = arcadeOpening(vDistrictLight,mat3(viewMatrix)[1],walkNight);
float streetCover = dot(openingRay,openingRay);
float streetCosine = dot(normal,openingRay);
float streetKey = arcadeCosine(streetCosine) * streetCover;
vec3 horizon = vec3(0.);
#if NUM_DIR_LIGHTS > 0
  horizon = horizonLight(normal,normalize(vViewPosition),mat3(viewMatrix)[1],
    directionalLights[0].direction,directionalLights[0].color) * (1. - walkNight);
#endif
if (layer >= 48. || layer == 19. || layer == 20.) {
  // The integrated wrap adds radius² / 3 to a unit Lambert response.
  // Normalise per channel to avoid a red cast in broad illumination.
  reflectedLight.directDiffuse /= 1. + skinScatter * skinRadius * skinRadius / 3.;
  reflectedLight.directSpecular *= .58 + .23 * skinGloss;
  reflectedLight.indirectSpecular *= .65 + .19 * skinGloss;
  reflectedLight.indirectDiffuse *= vec3(1.14,1.16,1.12);
  // Diffusion around the jaw and fingers softens the transition from
  // warm shop light into shadow.
  // Spill is the cosine against the nearby shop, after posing. At a
  // shallow angle a thin layer of skin scatters some of that light back
  // towards the street. Keep the hairline and eye sockets in shadow.
  float shop = sqrt(resolvedSpill);
  vec3 warm = mix(vec3(.096,.047,.014), vec3(.26,.141,.043), walkNight) * shop;
  float facingSkin = clamp(dot(normal, normalize(vViewPosition)),0.,1.);
  float rimSkin = (1. - facingSkin) * (1. - facingSkin);
  if (layer == 20.) {
    warm += vec3(.204,.052,.028) * rimSkin * shop * clamp(panel.z,0.,1.);
    warm += vec3(.07,.052,.03) * skinScatter;
  }
  // Soft return from the road under a peak or brow. Once the face
  // reaches a pool of shop light, the local bounce already covers it.
  float shade = 1. - smoothstep(.0, .28, resolvedSpill);
  float pavement = .26 + .98 * vWalk.z;
  warm += vec3(.202, .137, .093) * pavement * shade * walkNight;
  // In the arcade the ground still sees the sun. A little of the
  // amber return reaches downward-facing skin, away from the windows.
  float sunReturn = (1. - walkNight) * pavement * shade * skinScatter;
  warm += vec3(.138, .111, .046) * sunReturn;
  reflectedLight.indirectDiffuse.b *= 1. - .14 * sunReturn;
  if (layer >= 48.) {
    // A peak intercepts the overhead light but leaves the reflected light
    // below it. Keep the underside of the jaw in contact with the neck.
    float peak = vCut.z * (1. - smoothstep(56., 84., abs(panel.x)));
    warm += vec3(.155,.107,.085) * peak * pavement * walkNight;
    reflectedLight.indirectSpecular *= 1. - .92*ocularMask;
    reflectedLight.directSpecular *= 1. - .91*ocularMask;
    reflectedLight.indirectSpecular += streetReflection;
    vec3 sky = mix(vec3(1.,1.,.96),vec3(.79,.87,1.),walkNight);
    reflectedLight.indirectSpecular += sky * (.96 * glint + .153 * tear + .008 * irisFill) * (1. - .43 * peak);
    reflectedLight.indirectSpecular += vec3(.29,.166,.077) * amberGlint * shop;
    // A separate, compact catchlight travels across the tear film as
    // the eye moves past a street lamp. The broad shop strip remains.
    if (corneaWeight > .001) {
      ${CORNEA_LAMP}
    }
    // A little light from the pavement reaches the eye below the brow.
    // The tear film follows the exposed part of the eye through a blink.
    // The white of the eye is a curved diffuse reflector, distinct
    // from the clear film over the pupil. The open street still reaches
    // the lower hemisphere when the brow cuts off overhead light.
    float globe = max(0.,ocularMask - eyeFilm) * (1. - .68 * hairCover);
    float sclera = smoothstep(.032,.18,diffuseColor.g) * globe;
    vec3 fillEye = mix(vec3(.19,.22,.28),vec3(.32,.36,.46),walkNight);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * fillEye * sclera
      * (.56 + .44*pavement) * (1. - .49*peak);
    reflectedLight.indirectSpecular += sky * (.104 * tear + .019 * irisFill)
      * (.33 + .67*walkNight) * (1. - .61 * hairCover);
    // A broad sky reflection on the orbital rim, nose and cheek.
    float skySide = 1. - vWalk.z;
    reflectedLight.indirectSpecular += sky * (.005 + .026 * skySide) * skinGloss;
    float clearSky = vCut.x < -.5 ? 1. - smoothstep(.015,.61,hairCover) : smoothstep(.012,.055,vCut.x);
    float visibleSkin = skinScatter * (1. - .6 * peak) * clearSky * (1. - jawBlend);
    ${PORTRAIT_LIGHT}
    // Fine facial down scatters skylight and shop light at grazing angles.
    reflectedLight.indirectDiffuse += downLight * visibleSkin * rimSkin
      * (.071 * sky * skySide + shop * vec3(.118,.071,.042));
    warm += vec3(.047,.063,.079) * (.52 + skySide) * visibleSkin;
    warm += vec3(.27,.098,.032) * rimSkin * shop * visibleSkin;
    // The cream of the lantern and the blue-grey sky can both be
    // visible in the oil film along a cheek as the head turns.
    reflectedLight.indirectSpecular += (.018 * sky * skySide + vec3(.068,.032,.009) * shop)
      * rimSkin * visibleSkin * (.25 + skinGloss);
    // The lower lip catches a broad reflection as the mouth turns.
    reflectedLight.indirectSpecular += vec3(.039,.019,.015) * lip * facingSkin * facingSkin;
    float contact = max(cavity,.75 * hairCover);
    reflectedLight.indirectSpecular *= 1. - .83 * contact;
    reflectedLight.directSpecular *= 1. - .56 * contact;
    reflectedLight.indirectDiffuse *= 1. - .33 * contact;
  }
  // A paper window subtends a much larger angle than a bare bulb.
  // Keep transmission through the ear even when it faces away.
  float windowPower = length(vWindowLight);
  if (windowPower > .01 && (layer >= 48. || layer == 20. || vCut.y < 0.)) {
    vec3 toWindow = vWindowLight / windowPower;
    vec3 sight = normalize(vViewPosition);
    float incidence = dot(normal,toWindow);
    float edge = saturate(.5 + .5 * incidence);
    float wrap = edge * edge;
    float power = windowPower * mix(.72,.94,walkNight);
    // Red scatters around the outer rim of an ear. Thicker regions
    // such as the jaw keep a narrower penumbra under the chin.
    float through = max(0.,-incidence) * (layer == 20. ? .84 * clamp(panel.z,0.,1.) : .19 * rimSkin);
    warm += (vec3(.175,.103,.035) * wrap + vec3(.57,.102,.036) * through) * power;
    if (layer >= 48.) {
      vec3 halfway = toWindow + sight;
      float m = saturate(dot(normal, halfway) * inversesqrt(max(.001,dot(halfway,halfway))));
      // Two scales of reflection. A broad lobe follows the moving
      // cheek and a smaller, brighter one rides over the nose and lips.
      float m2 = m * m, m8 = m2 * m2 * m2 * m2;
      float oil = m8 * m8;
      float gloss = .023 * m8 + oil * oil * (.074 * skinGloss + .048 * lip);
      float clearSkin = (1. - .82 * hairCover) * (1. - .83 * cavity) * skinScatter;
      reflectedLight.indirectSpecular += vec3(1.,.64,.34) * gloss * power * wrap * clearSkin;
    }
  }
  if (layer >= 48. || layer == 20. || vCut.y < 0.) {
    ${BOUNCE_SKIN}
    // Warm blood under the fine skin of the pinna and nose diffuses
    // light further than the thicker cheeks. The eye film and hair
    // keep their own glints. Ease off below the jaw on both meshes.
    float thin = layer == 20. ? clamp(panel.z,0.,1.) : .36 * noseTip;
    float flesh = form * skinScatter * (1. - .82*hairCover) * (1. - .75*jawBlend);
    // The outward cheek sees the open street even with the window
    // behind the head. Exchange the uniform fill for that side light.
    // Red scatters further through the terminator than blue or green.
    float turn = streetCover * flesh;
    float shadeSide = 1. - max(streetKey,wall);
    reflectedLight.indirectDiffuse *= 1. - turn * shadeSide * vec3(.24,.31,.29);
    float penumbra = max(0.,arcadeCosine(streetCosine+.19) - 1.19 * streetKey);
    vec3 openRadiance = mix(vec3(.46,.34,.248),vec3(.49,.308,.221),walkNight);
    warm += turn * (openRadiance * streetKey + vec3(.64,.129,.04) * penumbra);
    warm += vec3(.322,.148,.077) * horizon.x * flesh;
    // Rayleigh fill is broad. Only the exposed plane gets the small
    // amber reflection of the low sun. The face, pinna and throat share
    // this response, including through the blend below the jaw.
    #if NUM_DIR_LIGHTS > 0
      vec3 skyRay = reflect(-normalize(vViewPosition),normal);
      float aligned = max(0.,dot(skyRay,directionalLights[0].direction));
      float sheen = pow(aligned, 12.) * horizon.x * flesh;
      reflectedLight.indirectSpecular += vec3(.15,.083,.039) * sheen * (.17+.83*skinGloss);
    #endif
    reflectedLight.indirectDiffuse += (vec3(.40,.118,.029) + vec3(.47,.096,.022) * thin)
      * horizon.y * flesh;
    ${SKIN_APERTURE}
    if (midface.z > .001 && abs(vEyeUp.w) > .5) {
      vec3 right = normalize(vEyeRight.xyz);
      vec3 down = -normalize(vEyeUp.xyz);
      vec3 front = cross(down,right)*sign(vEyeUp.w);
      mat3 basis = mat3(right,down,front);
      float skin = midface.z * flesh;
      float extent = length(vWindowLight);
      vec3 direction = (vWindowLight / max(.001,extent)) * basis;
      float room = facialShade(midface.xy,direction,5.) * min(extent,1.) * skin;
      // Red light travels farther across the boundary under the skin.
      // Leave the tear film and corneal highlights in front of the lid.
      warm *= 1. - room * vec3(.41,.55,.61);
      reflectedLight.indirectDiffuse *= 1. - room * vec3(.17,.24,.28);
      #if NUM_DIR_LIGHTS > 0
        float shade = facialShade(midface.xy,directionalLights[0].direction*basis,1.2)
          * skin * horizon.z;
        reflectedLight.directDiffuse *= 1. - shade * vec3(.53,.67,.75);
        reflectedLight.directSpecular *= 1. - .93*shade;
      #endif
    }
  }
  reflectedLight.indirectDiffuse += diffuseColor.rgb * warm;
  if (noseTip > .001) {
    // Road and shop returns overlap on the downward-facing wings.
    // Soften the amber peak in the diffuse light only, preserving
    // luminance and leaving the oil-film reflection free to move.
    vec3 light = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
    float amber = max(0.,.91*light.g-light.b);
    float scatter = noseTip*mix(.42,.29,walkNight);
    reflectedLight.indirectDiffuse += vec3(0.,-.101,1.) * amber * scatter;
  }
} else if (layer == 31. || layer == 32.) {
  reflectedLight.directSpecular *= .14;
  reflectedLight.indirectSpecular *= .17;
  if (layer == 32.) {
    // Round the lower edge of the enamel and keep it in the lip's
    // shadow until exposed. The geometry already carries the gaps.
    float incisor = 1. - smoothstep(5.,21.,abs(panel.x));
    float rim = smoothstep(1.3,4.5,-panel.y);
    float tooth = abs(panel.x);
    float lane = tooth<8. ? tooth*.125 : 1.+(tooth-8.)/6.55;
    float crown = 1.-abs(2.*fract(lane)-1.);
    float reveal = smoothstep(.1,.74,vLook.z);
    float depth = smoothstep(-1.55,3.16,-panel.y+.12*sign(panel.x));
    // Round each front face between the shaded interdental contacts.
    // Warm skylight reaches the thin edge first as the lip lifts.
    float curve = smoothstep(.01,.62,crown);
    float shade = (.51+.49*depth)*(.67+.33*curve)*(.64+.36*incisor);
    reflectedLight.directDiffuse *= shade;
    reflectedLight.indirectDiffuse *= shade;
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.22,.14,.079) * walkNight * shade;
    reflectedLight.indirectSpecular += vec3(.064,.053,.038) * incisor * rim * reveal * (.2+.8*curve);
  } else {
    // The vault is recessed. A little reflected light catches the tongue
    // behind the lower lip without lighting the back of the mouth.
    float tongue = 1. - smoothstep(.02,.22,abs(panel.z - .78 - .00029 * panel.x * panel.x));
    float open = smoothstep(.25,.81,vLook.z) * (1. - smoothstep(8.,25.,abs(panel.x)));
    float cleft = exp(-.47*panel.x*panel.x);
    float papilla = sin(panel.x*8.1+7.*sin(panel.z*89.))*sin(panel.z*190.+panel.x*4.);
    float fine = 1.-smoothstep(.09,.34,footprint.x);
    reflectedLight.indirectDiffuse += vec3(.105,.021,.018) * open * tongue
      * (1.-.21*cleft+.096*fine*papilla);
  }
} else if (layer >= 12. && layer < 16.) {
  // Finish all derivative work before trimming the outermost tips.
  if (hairTrim > 1.) discard;
  // Glancing reflections on combed hair come from the bright side of
  // the street. Preserve the dark core between strands and at the nape.
  float grazing = 1. - abs(dot(normal, normalize(vViewPosition)));
  float skyView = 1. - smoothstep(.29,.98,vWalk.z);
  float sheen = grazing * grazing * resolvedSpill * (.26 + .74 * walkNight);
  // A soft streak crossing the locks, broken by the combed texture.
  // Let the crown catch some sky even under the unlit shop eaves.
  float comb = sin(24. * panel.x + 1.74 * sin(12. * panel.y));
  float band = dot(normal, normalize(vViewPosition)) - .73 - .056 * comb;
  float sheenBand = exp(-21.*band*band) * (.96 - .73 * vWalk.z);
  if (panel.z < -.99 || panel.z >= 1.75) {
    // Reconstruct the comb direction in view space from the moving
    // section. The broad skylight reflects across the strands, not
    // across an entire smooth cap. The second lobe faces the shops.
    vec3 tangent = fibreAxis;
    vec3 sky = mat3(viewMatrix) * vec3(.28,.91,.30);
    vec3 halfLight = normalize(normalize(vViewPosition) + sky);
    float jitter = sin(panel.x * 57. + panel.y * 11. + min(2.,panel.z) * 13.)
      * (1. - smoothstep(1.,3.1,dot(footprint,vec2(57.,11.))));
    float tilt = dot(tangent,halfLight) + .057 * jitter;
    float ridge = exp(-12.*tilt*tilt) * (.53 + .47 * max(.0,dot(normal,sky)));
    // A wider, lower reflection from the road and shopfronts keeps
    // the vertical sections legible beneath the narrower sky streak.
    float nearSide = dot(tangent,normalize(vViewPosition));
    float fill = exp(-3.1 * nearSide * nearSide);
    sheenBand = .36 * sheenBand + ridge * (.55 - .22 * vWalk.z)
      + (.084 + .15 * skyView) * (.39 + .61 * fill);
    if (panel.z >= 1.75) {
      // Resolve the reflected window along the shaft, with a broader
      // amber return below the bright edge as the wearer turns.
      float power = length(vWindowLight);
      vec3 source = vWindowLight / max(.001,power);
      vec3 ray = source + normalize(vViewPosition);
      float slant = dot(tangent,ray) * inversesqrt(max(.001,dot(ray,ray))) - .048;
      float lamp = exp(-52. * slant * slant) + .27 * exp(-13. * (slant + .16) * (slant + .16));
      sheen += power * lamp * (.17 + .63 * max(0.,dot(normal,source)));
      ${FIBRE_LIGHT}
      // Extend the same open side of the street across the hair. The
      // strip runs along the curl as the head turns. Suppress it in
      // the undercut and separate the loose flyaways from the scalp.
      vec3 arch = openingRay + normalize(vViewPosition);
      float trace = dot(tangent,arch) * inversesqrt(max(.001,dot(arch,arch))) + .057*jitter;
      float bandWidth = smoothstep(2.,5.,panel.z);
      float ribbon = exp(-mix(22.,86.,bandWidth) * trace * trace);
      vec3 silkLight = mix(vec3(.153,.131,.115),vec3(.244,.118,.045),walkNight);
      reflectedLight.indirectSpecular += silkLight * streetKey * ribbon
        * (.13 + .87 * bandWidth) * (.38 + .62 * skyView) * (.37 + .63 * looseGlint);
      #if NUM_DIR_LIGHTS > 0
        // A fibre refracts a grazing ray along its own tangent. The
        // shift across the tangent varies with the lifted ends so a
        // broad return breaks into finer lines on the flyaways.
        vec3 key = directionalLights[0].direction;
        float axial = dot(tangent,key) + nearSide - .089 + .045*jitter;
        float lobe = exp(-10. * axial * axial);
        float loose = smoothstep(2.,5.,panel.z) * (.76 + .24*jitter);
        float backlit = horizon.y * (.43 + .57*lobe) + horizon.x * grazing * lobe * .54;
        reflectedLight.indirectSpecular += vec3(1.48,.743,.218) * backlit * (.092 + 1.28*loose);
        float thread = exp(-67. * axial * axial) * loose * skyView;
        reflectedLight.indirectSpecular += vec3(.38,.218,.093)
          * thread * (horizon.x*grazing + horizon.y) * (.3+.7*looseGlint);
      #endif
      // Light coming through the fringe is warmer than the narrow
      // skylight glint. Both travel with the lock as the head turns.
      float band = exp(-41.*(tilt-.11)*(tilt-.11));
      vec3 silver = vec3(.064,.069,.078)*band*(.22+.78*skyView);
      vec3 warm = vec3(.085,.041,.016)*lamp*(.13+power);
      reflectedLight.indirectSpecular += (silver+warm)*looseGlint*lockGloss;
      // Let the skylight spread along the curve. At a rolled-under
      // tip a low, warm bounce from the pavement replaces that light.
      float tipTurn = smoothstep(.63,.95,panel.y);
      sheenBand = .58 * sheenBand + .34 * exp(-24. * tilt * tilt) * skyView
        + (.093 + .08 * grazing) * fill;
      sheen += (.048 + .07 * tipTurn + .046 * grazing) * (.64 + .36 * fill)
        * (.63 + .37 * walkNight);
    }
    sheen += .14 * ridge * resolvedSpill;
    lockGloss *= (1.01 + .15 * jitter) * (1. - .58 * smoothstep(.59,.79,vWalk.x));
  }
  reflectedLight.directSpecular *= lockGloss;
  reflectedLight.indirectSpecular *= lockGloss;
  reflectedLight.indirectSpecular += vec3(.114,.063,.032) * sheen * lockGloss;
  if (panel.z >= 1.75) {
    // Black hair picks up the blue of the sky in the reflected streak.
    // Between the streaks most of that short-wave light is absorbed.
    // Keep the lighter temple hairs silver in the same light.
    float pigment = layer == 15. ? .18 : 1.;
    float dispersed = smoothstep(2.,5.6,panel.z);
    // Cuticle reflection retains the colour of the sky. Only the
    // return travelling through the hair picks up its brown pigment.
    vec3 tint = mix(vec3(.97,.94,.91),vec3(.82,.79,.84),walkNight);
    tint *= mix(vec3(1.),vec3(1.09,1.015,.86),pigment);
    reflectedLight.indirectSpecular *= tint;
    reflectedLight.indirectDiffuse *= tint * mix(vec3(1.),vec3(1.07,.87,.56),pigment);
    // Darken the dense undercoat at the part without crushing the finer
    // shafts that lift away from it or smearing the moving window glint.
    float packing = 1.-dispersed;
    reflectedLight.indirectSpecular *= 1.-.31*packing;
    reflectedLight.directSpecular *= 1.-.16*packing;
    reflectedLight.indirectSpecular += mix(vec3(.045,.044,.044),vec3(.029,.023,.021),walkNight)
      * sheenBand * lockGloss;
    // Under the eaves the last glints are small clusters of exposed
    // fibres, separated by darker bands far below the smooth sky lobe.
    float breakUp = looseGlint * (sheenBand + .28 * sheen) * (.24 + .76 * dispersed);
    // Keep an intermittently lit edge inside the silhouette. The lifted
    // ends admit sky between fibres, the dense root stays dark.
    float edgeRay = dispersed * smoothstep(.17,.82,grazing) * skyView;
    vec3 edgeLight = mix(vec3(.221,.132,.086),vec3(.112,.126,.207),walkNight);
    reflectedLight.indirectSpecular += (vec3(.159,.109,.066)+edgeLight*edgeRay)*breakUp;
    float dense = pigment * (.44 + .56 * packing) * (1. - .67 * grazing);
    reflectedLight.indirectSpecular *= 1. - .53 * dense;
    reflectedLight.indirectDiffuse *= 1. - .41 * dense;
    reflectedLight.directDiffuse *= mix(vec3(1.),vec3(1.14,.98,.71),pigment);
    // Window, sky and cuticle reflections can overlap at the same
    // grazing angle. Roll off just their combined peak, retaining the
    // colour and moving glints of the individual light sources.
    vec3 gloss = reflectedLight.indirectSpecular + reflectedLight.directSpecular;
    float peak = max(max(gloss.r,gloss.g),gloss.b);
    // A small number of lifted shafts transmit the sun directly. Let
    // those highlights peak above the dense, glossy mass behind them.
    float transmission = max(horizon.y, grazing * resolvedSpill);
    float lifted = dispersed * smoothstep(.08,.71,transmission + .42*looseGlint);
    float shoulder = inversesqrt(1. + mix(119.,5.7,lifted) * peak * peak);
    reflectedLight.indirectSpecular *= shoulder;
    reflectedLight.directSpecular *= shoulder;
    // When a broad lock enters the scalp its glint can disappear in
    // one triangle. Return a little scattered light only to those dark
    // roots, leaving the parting and the highlight on each shaft intact.
    float overlap = vCut.z < -.5 ? smoothstep(1.628,1.664,vCut.x)
      : 1. - smoothstep(.51,.79,panel.y);
    vec3 bounce = reflectedLight.indirectSpecular + reflectedLight.directSpecular
      + reflectedLight.indirectDiffuse + reflectedLight.directDiffuse;
    float shadow = 1. - smoothstep(.001,.018,dot(bounce,vec3(.21,.72,.07)));
    reflectedLight.indirectDiffuse += vec3(.0061,.0046,.0037) * shadow * (.22 + .78 * overlap)
      * (.52 + .65 * lockGloss) * (1. - smoothstep(4.,5.,panel.z));
  } else {
    reflectedLight.indirectSpecular += mix(vec3(.049,.048,.053), vec3(.028,.028,.034),walkNight) * sheenBand * lockGloss;
  }
} else if (layer == 36.) {
  // An eyelash only sees part of the light behind a head. Temper
  // grazing reflections from the neon rim light under the brow.
  bool browHair = vCut.y > .5 && vCut.y < 1.5;
  float margin = vCut.y > .5 ? abs(panel.x - (browHair ? 0. : 4.)) : 0.;
  float feather = smoothstep(.24,.99,margin);
  // Brows lie close to the dark pigment beneath them. A bright rim
  // on each side of a fine ribbon reads as two separate pale hairs.
  reflectedLight.directSpecular *= (browHair ? .55 : 1.) * mix(.12,.043,walkNight);
  reflectedLight.indirectSpecular *= browHair ? .12 : .27;
  reflectedLight.directDiffuse *= mix(.66,.31,walkNight);
  reflectedLight.indirectDiffuse += vec3(.024,.013,.009)
    * (browHair ? .24 + .144*feather*(1.-smoothstep(.3,1.2,footprint.x)) : .31+.83*feather)
    * (1.-.58*walkNight);
} else if (woven) {
  ${CLOTH_LIGHT}
  // After dark the deep indigo and persimmon dyes still return a
  // little window light from within the folds. The sleeves are broad
  // enough to face both lanterns at once, even where their directional
  // contributions cancel in the light gather.
  if (cottonPrint) {
    vec3 scatter = vec3(.135,.066,.036) * (.5 + .5*broad) + vec3(.045,.063,.127)*up;
    reflectedLight.indirectDiffuse += walkNight * scatter * yarnTint * (.73 + .58*loft);
  }
  // The raised cables of a dark sweater can still see the strip of
  // sky beside an umbrella. Only the upper arc of each braid catches
  // that light. The crossing underneath remains in contact shadow.
  if (!cottonPrint && nap > .6) {
    float top = dot(normal,mat3(viewMatrix)[1]);
    float loftLight = smoothstep(-.41,.78,top);
    float deep = 1. - smoothstep(.034,.191,dot(diffuseColor.rgb,vec3(.21,.72,.07)));
    vec3 sky = mix(vec3(.044,.063,.112),vec3(.107,.125,.235),walkNight);
    reflectedLight.indirectDiffuse += sky * yarnTint * deep * (.16 + .84*loftLight)
      * (.53 + .47*up);
  }
  // Light that passes between the threads returns from the folded
  // panel behind them. Raised fibres catch it over a broader angle.
  float fold = horizon.y + horizon.x * graze * (.23 + .58*nap);
  // Tubular sleeves and overlapping returns under a lapel see less
  // of the upper sky than the shoulder. Preserve window-facing folds.
  float hidden = (1. - smoothstep(-.67,.52,dot(normal,mat3(viewMatrix)[1])))
    * (1. - .66*soft) * (1. - .53*horizon.x);
  reflectedLight.indirectDiffuse *= 1. - hidden * (.32 + .18*nap);
  // The cloth shares the face's two-sided illumination. The underside
  // of each raised fold loses the ambient opening before its crest does.
  float turned = streetCover * (1. - streetKey) * (1. - min(1.,resolvedSpill));
  reflectedLight.indirectDiffuse *= 1. - turned * (.19 + .22*hidden);
  // A rolled edge blocks part of the sky on the underside of a fold.
  // The fibres on its exposed crest see a narrow strip of cold light,
  // even on the shoulder opposite the window. Keep the warm side lit.
  float zenith = dot(normal,mat3(viewMatrix)[1]);
  float shadeCloth = hidden * (1.-smoothstep(.05,.68,resolvedSpill));
  float rimCloth = smoothstep(.13,.77,zenith)*graze;
  reflectedLight.indirectDiffuse *= 1. - vec3(.23,.24,.16)*shadeCloth;
  reflectedLight.indirectSpecular += yarnTint * vec3(.088,.116,.178)
    * rimCloth * (.22+.78*nap) * (.42+.58*walkNight);
  vec3 streetDye = mix(vec3(.35,.252,.189),vec3(.575,.262,.088),walkNight);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * streetDye * streetKey;
  reflectedLight.indirectSpecular += yarnTint * streetDye * streetKey * nap * loft * .61;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.28,.143,.043) * horizon.x;
  reflectedLight.indirectSpecular += (yarnTint + vec3(.088)) * vec3(.56,.286,.097) * fold;
} else if (layer == 16.) {
  float grazing = 1. - abs(dot(normal, normalize(vViewPosition)));
  float sheen = grazing * grazing * grazing * .37;
  reflectedLight.indirectDiffuse += sheen * (reflectedLight.indirectDiffuse + .52 * reflectedLight.directDiffuse);
}
${CLUB_GLOSS}
`;

// The street's occlusion history follows the camera. On a turning head
// it repeatedly projects the previous ear and hair across the cheek.
// At portrait distance use the contact already fitted to this pose.
// Keep direct shadows, socket relief and the measured shop spill.
const WALKER_AO = /* glsl */ `
bool movingHead = layer >= 48. || layer == 20. || (layer == 19. && vCut.y < 0.)
    || (layer >= 12. && layer < 16.) || layer == 36. || layer == 31. || layer == 32.;
// The sculpted clothing already has contact at the seams. Keep some
// of the moving screen shadow for large occluders such as a raised arm.
float localContact = (movingHead ? 1. : woven ? .47 : 0.) * (1. - smoothstep(4.,9.,vViewPosition.z));
vec3 posedDiffuse = reflectedLight.indirectDiffuse;
vec3 posedGloss = reflectedLight.indirectSpecular;
#include <aomap_fragment>
reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,posedDiffuse,localContact);
reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular,posedGloss,localContact);
`;

// Screen-space occlusion sees only the side facing the lens. The back
// of the cloth can still see the sky and the windows behind the crowd.
// Apply their transmitted light after the visible face's occlusion.
const FLAG_BOUNCE = /* glsl */ `
if (woven && vViewPosition.z < 15.) {
  // Multiple scattering between a sleeve and the chest returns a
  // little light to the darkest folds. Retain the colour of the fibre
  // and fade before the distant crowd takes over.
  vec3 lit = reflectedLight.indirectDiffuse + reflectedLight.directDiffuse;
  float trough = 1. - smoothstep(.002,.039,dot(lit,vec3(.21,.72,.07)));
  float bounce = trough * (1.-smoothstep(7.,15.,vViewPosition.z));
  vec3 source = mix(vec3(.023,.025,.039),vec3(.031,.018,.013),walkNight);
  reflectedLight.indirectDiffuse += source * bounce * sqrt(max(diffuseColor.rgb,vec3(0.)));
}
if (layer == 16.) {
  vec3 bounce = vec3(.22,.23,.27) + vCut.z * vec3(.32,.18,.081);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * flagTransmission * walkNight * bounce;
} else if (layer == 31.) {
  // The recessed mouth receives light scattered through the lower lip.
  // It sits behind the lips in the camera's occlusion buffer.
  float spill = smoothstep(.18,.7,vLook.z) * smoothstep(.5,.76,panel.z)
    * (1. - smoothstep(12.,27.,abs(panel.x)));
  // A red penumbra where the damp lining turns under the upper lip.
  // Keep some of it in the corners even when the tongue is out of view.
  float turn = 1.-smoothstep(.0,.36,panel.z);
  float glow = (.39+.61*smoothstep(.05,.61,vLook.z)) * (1.-smoothstep(14.,29.,abs(panel.x))*.74);
  reflectedLight.indirectDiffuse += vec3(.033,.007,.006)*spill
    + vec3(.036,.0054,.0048)*glow*(.52+1.46*turn);
} else if (layer == 19. && vCut.y < 0.) {
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.137,.118,.104) * (1. + .25 * walkNight) * (1. - jawBlend);
  // The jaw curves up towards the ears. Keep its soft contact on
  // the neck even in a close shot without the street's history.
  float jawLine = vCut.z - .006 * vCut.x * vCut.x;
  float chinShade = smoothstep(12.,61.,jawLine) * smoothstep(-.79,.44,panel.z);
  // The turned-up collar screens light coming from below. Limit the
  // return near its edge even if the neck lies outside the shadow map.
  float neckline = (1.-smoothstep(12.,43.,vCut.z)) * localContact;
  reflectedLight.indirectDiffuse *= 1. - .32 * neckline;
  reflectedLight.directDiffuse *= 1. - .15 * neckline;
  // The contact already includes occlusion from the chin. Keep the
  // broader cast shadow on the throat without a second dark border.
  vec3 underChin = mix(vec3(.42,.48,.51),vec3(.083),jawBlend);
  reflectedLight.indirectDiffuse *= 1. - underChin * chinShade * localContact;
  // The underside of the jaw screens overhead sources but leaves
  // low windows lighting the sides of the neck.
  float high = smoothstep(.02,.71,dot(vWindowLight,mat3(viewMatrix)[1]));
  float jawShadow = chinShade * (1. - jawBlend) * localContact;
  reflectedLight.directDiffuse *= 1. - jawShadow * (.16 + .26 * high);
  reflectedLight.indirectSpecular *= 1. - .47 * jawShadow;
} else if (layer == 20.) {
  // The thin rim of the ear transmits lantern light even where the head
  // hides the source. Keep the darker folds in the original albedo.
  float transmitted = (.62 + .38*walkNight) * (.79 + .21*vWalk.z) * clamp(panel.z,0.,1.);
  reflectedLight.indirectDiffuse += (diffuseColor.rgb * vec3(.19,.143,.117)
    + vec3(.021,.009,.006)) * transmitted;
} else if (layer >= 48.) {
  // Light scattered back from clothing reaches the chin and cheeks
  // even when a raised sleeve blocks their view of the sky. Taper the
  // return on skin that already receives direct light or shop spill.
  float collar = smoothstep(16.,87.,panel.y) * smoothstep(.007,.084,panel.z);
  float incoming = dot(reflectedLight.indirectDiffuse + reflectedLight.directDiffuse,vec3(.21,.72,.07));
  float covered = 1. - smoothstep(.009,.071,incoming);
  float returnLight = collar * covered * (.46 + .78 * vWalk.z) * (1. - .71 * walkNight);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.176,.129,.087) * returnLight * (1. - jawBlend);
  // Return a little of the light lost to the cap's screen-space shadow.
  // This also breaks up the hard boundary where the visor meets the face.
  vec3 warmth = vec3(.074,.056,.047) * vCut.z + vec3(.03,.017,.011);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * warmth * walkNight;
  // A wet street is a broad source below the eyes. The brow blocks
  // overhead light but not this return. Scatter it under the surface,
  // protecting dark pigment, the mouth opening and the corneal glints.
  float orbit = smoothstep(-36., -9., panel.y) * (1. - smoothstep(33.,78.,panel.y));
  float flesh = smoothstep(.026,.14,diffuseColor.r) * (1. - eyeFilm * .8);
  float bounce = orbit * flesh * covered * skinScatter * walkNight * (.67 + .33 * vWalk.z);
  reflectedLight.indirectDiffuse += (diffuseColor.rgb * vec3(.22,.173,.139)
    + vec3(.024,.013,.01)) * bounce;
  reflectedLight.indirectDiffuse *= 1. - .079 * jawBlend;
}
// Both meshes receive the same light reflected by the collar and
// scattered under the jaw. A strongly lit cheek no longer drops
// straight to the throat's unlit colour when the head turns.
if (jawBlend > 0. && (layer >= 48. || (layer == 19. && vCut.y < 0.))) {
  vec3 scatter = mix(vec3(.146,.122,.092),vec3(.16,.137,.111),walkNight);
  scatter += vec3(.128,.061,.018) * horizon.x;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * scatter * jawBlend;
}
`;

export function finishWalkers(shader: Parameters<THREE.Material['onBeforeCompile']>[0], flag?: THREE.Texture) {
  fitSkin(shader);
  fitLips(shader);
  const iris = irisStudy();
  shader.uniforms.irisSheet = { value: iris.map };
  shader.uniforms.irisReady = iris.loaded;
  const atlas = streetPortraits(), fabrics = streetWardrobe(), micro = skinRelief();
  shader.uniforms.kinuSkin = { value: micro.map };
  shader.uniforms.kinuReady = micro.loaded;
  shader.uniforms.supporterFlag = { value: flag ?? null };
  shader.uniforms.streetSheet = { value: atlas.map };
  shader.uniforms.printReady = atlas.loaded;
  shader.uniforms.wardrobeSheet = { value: fabrics.map };
  shader.uniforms.wardrobeReady = fabrics.loaded;
  shader.uniforms.soraHairHeight = realThinWire.height;
  shader.vertexShader = PORTRAIT_FIT + 'attribute vec4 combAxis; uniform float soraHairHeight; varying vec4 vTailoring, vEyeRight, vEyeUp; varying vec3 vCut, vLook, vDistrictLight;\n' + shader.vertexShader
    .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
      if (fineHair && styled && pattern.z > 5.5 && abs(combAxis.w) > .001 && gl_Position.w > .001) {
        // Measure a fibre across the direction of growth in the image.
        // At close focus the thinnest taper can miss a row of samples.
        // Widen only the missing fraction, up to a quarter pixel per side.
        float scale = .5*soraHairHeight*projectionMatrix[1][1]*length(vLook)/gl_Position.w;
        float resolve = smoothstep(1450.,4860.,scale);
        vec2 crossHair = vec2(-vLook.y,vLook.x);
        vec2 direction = crossHair*inversesqrt(max(1.e-9,dot(crossHair,crossHair)+.005*dot(vLook,vLook)));
        vec3 edge = cross(vNormal,normalize(vLook));
        float side = dot(edge.xy,direction)*combAxis.w;
        float radius = scale*.000225*abs(side);
        float grow = clamp(.53-radius,0.,.245)*resolve*smoothstep(0.,.045,abs(side));
        vec2 pixels = vec2(projectionMatrix[0][0]/projectionMatrix[1][1],1.)/soraHairHeight;
        gl_Position.xy += 2.*gl_Position.w*sign(side)*direction*grow*pixels;
      }`)
    .replace('#include <normal_vertex>', /* glsl */ `#include <normal_vertex>
      float variant = fract(33.77 * length(batchingMatrix[1].xyz));
      float patchId = garment.z == 2. && garment.w == 0. ? 17. : garment.w;
      if (patchId == 17. && bearing > .39) patchId = bearing < .72 ? 21. : 22.;
      if (patchId == 30. && bearing < .39) patchId = 8.;
      // Lash roots follow the same lids through the colour and shadow
      // passes, but the fibres themselves never take a portrait print.
      if (patchId >= 48. && garment.y == 0.) patchId = 36.;
      bool crown = patchId >= 12. && patchId < 16. && pattern.z >= .75;
      float portrait = crown ? fract(pattern.z) * 64. : patchId;
      if (portrait == 48. && supporter) portrait = bobbed ? 56. : mature ? 52. : 48.;
      if (patchId == 14. && supporter) patchId = bobbed ? 13. : mature ? 12. : 14.;
      vCut = vec3(0.);
      vLook = vec3(gaze,cheer);
      vEyeRight = vEyeUp = vec4(0.);
      if (articulatedEye && garment.y < 0.) {
        // Rotate a rigid optical frame with the head. Never estimate the
        // curvature from neighbouring fragments across a triangle edge.
        mat3 toView = mat3(modelViewMatrix)*mat3(batchingMatrix);
        vec3 across = vec3(cos(roll),sin(roll),0.);
        vec3 up = vec3(-sin(roll),cos(roll),0.);
        mat2 pitch = mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt));
        mat2 yaw = mat2(cos(twist),-sin(twist),sin(twist),cos(twist));
        across.yz = pitch * across.yz;
        up.yz = pitch * up.yz;
        across.xz = yaw * across.xz;
        up.xz = yaw * up.xz;
        if (leftHanded) { across.x = -across.x; up.x = -up.x; }
        vEyeRight = vec4(toView*across,1000.*(1.578-position.y));
        vEyeUp = vec4(toView*up,(1.+variant)*(leftHanded ? -1. : 1.));
      }
      // Reuse gaze for the direction of growth on hair. Turn it in
      // the same frame as the normal, including mirrored supporters.
      if (styled) {
        if (fineHair && pattern.z > 5.5) vEyeRight.xy = vec2(sign(combAxis.w),abs(combAxis.w));
        vec3 axis = combAxis.xyz;
        axis.xy = mat2(cos(roll),sin(roll),-sin(roll),cos(roll)) * axis.xy;
        axis.yz = mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt)) * axis.yz;
        axis.xz = mat2(cos(twist),-sin(twist),sin(twist),cos(twist)) * axis.xz;
        if (leftHanded) axis.x = -axis.x;
        vLook = mat3(modelViewMatrix) * mat3(batchingMatrix) * axis;
      }
      if (patchId == 36. && fineHair) vCut.y = pattern.x > 2. ? 2. : 1.;
      if (patchId == 19. || patchId == 20.) {
        // These parts never receive the eye and jaw motion. Carry the
        // registered skin tint in the same interpolator.
        vLook = vec3(1.);
        if (supporter) {
          int castId = (bobbed ? 8 : mature ? 4 : 0) + int(floor(variant * (mature ? 2. : 4.)));
          vec3 skin = complexionFit[castId] * portraitBalance;
          vLook = mix(vec3(1.), skin, .81);
          if (garment.x == 4.) vLook *= vec3(.928,.91,.80);
        }
        if (patchId == 19. && garment.x == 4.) vCut = 1000. * (position - vec3(.318,1.414,.25));
        else if (patchId == 19. && position.y > 1.36 && abs(position.x) < .10)
          vCut = vec3(abs(position.x) * 1000.,-1.,(position.y - 1.415) * 1000.);
      }
      if (portrait >= 48.) {
        portrait += floor(variant * (mod(portrait, 8.) < 4. ? 4. : 2.));
        if (crown) {
          vec2 cell = vec2(mod(portrait, 8.), floor(portrait / 8.));
          vec2 px = fitPortrait(position, int(portrait) - 48).xy;
          vCut.xy = (cell + .5 + clamp(px, vec2(-109.,-117.),vec2(109.,117.)) / vec2(256.,384.)) * .125;
          vCut.z = fineHair ? 0. : smoothstep(.015,.104,position.z) * .86;
        } else {
          patchId = portrait;
          vCut.x = fineHair ? -1. : pattern.x;
          vCut.y = lidClose;
          if (withCap) vCut.z = smoothstep(1.535,1.608,position.y) * smoothstep(.041,.087,position.z);
        }
      }
      vTailoring = vec4(patchId >= 48. ? fitPortrait(position, int(patchId) - 48) : pattern, patchId);
      // The layer is an integer decoded by rounding. Share the free
      // fraction with the normal fit in both batches.
      if (patchId >= 48. || patchId == 19.) vTailoring.w += .375 * jawContact;
      if (patchId == 19. && vCut.y < 0. && pattern.y >= 48.) {
        vTailoring.y = 2. * fract(pattern.y);
        if (!supporter) {
          float row = floor(pattern.y) - 48.;
          int castId = int(row + floor(variant * (mod(row,8.) < 4. ? 4. : 2.)));
          vLook = mix(vec3(1.), complexionFit[castId] * portraitBalance, .88);
        }
      }
      // Decode after registering the portrait, before interpolation.
      // 2 is the scalp, 3–4 the folded lock, 5 the loose strands and
      // 6 the individual filaments in the closest cut.
      if (styled) vTailoring.z = floor(pattern.z) + 1.;
      // Kinu has no photographic overlay. Reuse its vacant coordinates
      // for bind height and the overlap with the upper ear rim.
      if (styled && fineHair) {
        float ear = garment.w == 14. && !withBand && !withCap
          ? smoothstep(.056,.072,abs(position.x)) * (1. - smoothstep(.047,.066,position.z))
            * smoothstep(-.017,.006,position.z) : 0.;
        vCut = vec3(position.y,ear * max(0.,1.581 - position.y),-1.);
        if (bobbed && (withBand || withCap)) {
          // Measure against the same bind-space curl that is tucked
          // under the tie or cap. Leave the nape free below the lobe.
          float curl = smoothstep(.055,.073,abs(position.x)) * smoothstep(-.018,.005,position.z)
            * (1. - smoothstep(.054,.077,position.z));
          float rim = min(position.y - 1.509,1.589 - position.y);
          vCut = vec3(position.y,curl * max(0.,rim),-2.);
        }
      }
      if (patchId == 16.) vCut.xy = vec2(gesture, sweepSpeed);
      if (patchId == 33.) vTailoring.y = position.y;
      if (patchId == 31. || patchId == 32.)
        vTailoring.xyz = vec3(position.x * 1000., (position.y - 1.51) * 1000., pattern.x);
      if (patchId == 30.) vTailoring.z = position.y;
      ${CLUB_PATTERN}`);
  shader.fragmentShader = SURFACE + shader.fragmentShader
    .replace('#include <shadowmap_pars_fragment>', walkerShadows)
    .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FLAG_LIGHT)
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + FINISH)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FOLDS)
    .replace('#include <aomap_fragment>', SCATTER + WALKER_AO + FLAG_BOUNCE);
}
