import { SKY_LUT } from './light-moods';

/**
 * The real picture's sky radiance function (round 27, LIGHT): GLSL shared by the sky's cubes (real/light-sky.ts). One
 * function, `realSky(dir)`, gives the radiance toward a direction: the scattering lookup's clear sky, the CIE overcast
 * deck in banks, the city's glow, and three layers of cloud over the clear share of the sky, each projected on its own
 * height over the Earth's curve (so cells shrink and crowd toward the horizon as clouds do, and fade into its haze):
 *
 * - cumulus 1.5 km up (the mood's broken cover, by day): heaped cells, lit on the flank toward the sun and on thin edges
 *   (a second look one cell sunward: lighter where the cloud thins toward the sun), the base its own shade from below;
 * - altocumulus 4.5 km up (`alto`, the low sun's mackerel sky the courses' mock-ups paint): patches of cloudlets in loose
 *   rows, each lit on its sunward side;
 * - cirrus 10 km up (`cirrus`): fine streaks along the wind, lit longest after sunset.
 *
 * Each layer takes the sun's light at its own height (`skySunLow/Mid/High`, light-moods.ts cloudSunlight): white by
 * day, orange and red through the long slant of a sunset, then gone into the Earth's shadow from the lowest layer up, so
 * a twilight's clouds glow over a blue hour as a real evening's do. Under a raining deck, ragged scud; the deck's banks
 * darker where thick by day and lighter at night, where the city's light catches the low bulges.
 *
 * Every octave of noise fades to its mean where one texel of the 512 cube covers half its cell (no shimmer, no banding
 * of far cloud), and the layers drift with `skyDrift` (km).
 */
/**
 * The sun's light on a cloud by its own sun's elevation (round 27 pass 3), one row per layer (light-moods.ts
 * cloudSunlight, the shader's `skySunLow/Mid/High` heights): a cloud a hundred kilometres toward the set sun sees it about
 * a degree higher than one overhead, so after sunset the clouds over the sun's horizon glow on while those overhead have
 * gone into the Earth's shadow. Elevations (rad) from `from` to `to` over `width` texels.
 */
export const CLOUD_LUT = { width: 128, from: -12 * Math.PI / 180, to: 30 * Math.PI / 180 } as const;

export const SKY_GLSL = /* glsl */ `
uniform sampler2D skyLut;
uniform highp sampler3D skyVolume;
uniform vec3 skyDisc;         // direction to the visible disc (above the saddle on the mountain pass)
uniform float skyBearing;
uniform vec2 skyValley;       // Nikkō sunrise, Hakone moonlight
uniform sampler2D skyCloudLut;  // the sun's light on a cloud by its own sun's elevation (rows: 1.5, 4.5, 10 km)
uniform vec2 skyCloudSun;       // x: that light's scale (0: the uniforms below, the moon's), y: the sun's elevation overhead (rad)
uniform float skyThin;          // the altocumulus kept toward the horizon (1 all)
uniform float skyGlowShare;     // colour of the low sun in the background, a smaller share in the bounced light
uniform vec3 skyLight;        // unit direction toward the key (sun or moon)
uniform float skyGain;        // the scatter lookup's gain (per unit source irradiance)
uniform vec3 skyOvercast;     // CIE overcast zenith radiance
uniform vec3 skyCityGlow;     // the city's light under the deck and in the low haze
uniform float skyCloud;       // 0 clear .. 1 overcast
uniform vec3 skySun;          // the sun's disc radiance (0 when hidden)
uniform vec3 skyGround;       // below the horizon: the far ground's radiance
uniform float skyBroken;      // 1 broken cloud below half cover, 0 an even blend toward the deck (A/B)
uniform vec4 skyLayers;       // the altocumulus field's cover, the cirrus, rain under the deck, the deck lit from below (night)
// A white cloud's lit side at 1.5, 4.5 and 10 km (the source's light there x albedo / pi): the sun after the air's slant,
// reddened and at last gone into the Earth's shadow after sunset; the moon's light at night.
uniform vec3 skySunLow, skySunMid, skySunHigh;
uniform vec4 skyDrift;        // the layers' drift (km): xy the low clouds', zw the high ones'
const float SKY_PI = 3.14159265;
float skyHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float skyNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return textureLod(skyVolume, (i + .5 + f) / 64., 0.).r;
}
// Value noise in octaves (rotated between octaves: no grid), each octave faded to its mean where one texel of the cube
// covers half its cell (lod: the texel's size in the first octave's cells), so far and low cloud never aliases. 0..1.
float skyFbm(vec2 p, float lod, float seed) {
  float s = 0., a = .5, w = 0.;
  for (int i = 0; i < 6; i++) {
    float keep = 1. - smoothstep(.25, .6, lod);
    if (keep <= 0.) break;
    s += a * mix(.5, skyNoise(vec3(p, seed + float(i) * 7.13)), keep); w += a;
    p = mat2(1.6, 1.2, -1.2, 1.6) * p; lod *= 2.; a *= .5;
  }
  // The octaves left out at their mean (six octaves weigh .984375 in all).
  return (s + .5 * (.984375 - w)) / .984375;
}
// Fibres: value noise in octaves without the rotation (the coordinates come in stretched along the fibres: the stretch
// holds at every octave), faded by the texel across them like skyFbm. 0..1.
float skyFibres(vec2 p, float lod, float seed) {
  float s = 0., a = .5, w = 0.;
  for (int i = 0; i < 5; i++) {
    float keep = 1. - smoothstep(.25, .6, lod);
    if (keep <= 0.) break;
    s += a * mix(.5, skyNoise(vec3(p, seed + float(i) * 5.71)), keep); w += a;
    p = p * 2.03 + vec2(3.1, 1.7); lod *= 2.03; a *= .5;
  }
  return (s + .5 * (.96875 - w)) / .96875;
}
// The cumulus' density field: heaps of a few kilometres with billows of a few hundred metres on them (less the
// billows' finest octaves for the light's look toward the sun: coarse).
float skyHeaps(vec2 p, float lod, float coarse) {
  return skyFbm(p * .22, lod * .22 * coarse, 2.) + (skyFbm(p * 1.3, lod * 1.3 * coarse, 9.) - .5) * .42;
}
// The altocumulus' cloudlets round p, one in each cell: soft discs of their own size (.55-1.45 of size) and thickness,
// their edges moved out by e (the erosion). Returns the union's body (the densest disc: continuous where two touch),
// the offset from the centre in radii (blended by body where they touch: no seam) and the thickness there.
vec4 skyCloudlets(vec2 p, float size, float soft, float e) {
  vec2 i = floor(p), f = fract(p);
  float body = 0., weight = 1e-4, thick = 0.; vec2 off = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec3 h = vec3(skyHash(vec3(i + g, 1.7)), skyHash(vec3(i + g, 4.1)), skyHash(vec3(i + g, 8.3)));
    vec2 r = g + .1 + .8 * h.xy - f;
    float s = size * (.55 + .9 * h.z);
    float b = 1. - smoothstep(s - soft, s + soft, length(r) + e);
    float w = b * b * b * b;
    body = max(body, b); off -= r / s * w; thick += h.z * w; weight += w;
  }
  return vec4(body, off / weight, thick / weight);
}
// The share of the sky a noise field (mean .5, its spread sd) covers above its cut for a cloud cover c (0..1): the cut
// at about the field's (1 - c) quantile.
float skyCut(float c, float sd) { return .5 + sd * 2.6 * (.5 - c); }
// The slant distance (km) along a direction of sine mu to a cloud layer h km up (the Earth's curve: a layer meets the
// horizon 140-320 km out), and the cosine at which the ray meets it.
vec2 skyLayer(float mu, float h) {
  const float R = 6360.;
  float d = sqrt(R * R * mu * mu + 2. * R * h + h * h) - R * mu;
  return vec2(d, (R * mu + d) / (R + h));
}
// Conservative sampling footprint at the cloud layer in kilometres, along the
// longer way: wider where the ray meets the layer slant.
float skyTexel(vec2 layer) { return layer.x * .0042 / max(layer.y, .035); }
// A cloud's colour: its lit side's radiance (sun) at the share it takes (lit), the light from the sky above (above,
// less through a thick cloud) and from the land and the horizon below (below, more under a thick base).
vec3 skyCloudColour(vec3 sun, float lit, float thick, vec3 above, vec3 below) {
  return sun * lit + above * (1. - .45 * thick) + below * (.35 + .25 * thick);
}
// The sun's light on a cloud of layer row at the point at (km over the ground from the camera; l the light's way): its own
// sun stands higher by the distance toward the light over the Earth's radius. Overhead's (the uniform) by day and under
// the moon.
vec3 skyCloudSunAt(float row, vec3 overhead, vec2 at, vec2 l) {
  float e = skyCloudSun.y + dot(at, l) / 6360.;
  if (skyCloudSun.x <= 0. || e > ${CLOUD_LUT.to.toFixed(6)}) return overhead;
  float u = clamp((e - ${CLOUD_LUT.from.toFixed(6)}) / ${(CLOUD_LUT.to - CLOUD_LUT.from).toFixed(6)}, 0., 1.);
  return texture2D(skyCloudLut, vec2(u * ${((CLOUD_LUT.width - 1) / CLOUD_LUT.width).toFixed(6)} + ${(0.5 / CLOUD_LUT.width).toFixed(6)}, (row + .5) / 3.)).rgb
    * skyCloudSun.x;
}
// A finite bank of cirrostratus in the low sun. Integrate extinction front to
// back. Curl the wind field across the bank, and take an extra density reading
// up-light for the self-shadow. The same continuous field crosses cube seams.
vec4 skyAfterglow(vec3 dir, float toward, float silver, float alto) {
  float h = max(0.,dir.y);
  vec2 wind = skyDrift.zw * .55 + vec2(37.,11.) * skyBearing;
  vec2 light = normalize(skyDisc.xz + vec2(.00001));
  float rise = smoothstep(-.043,.057,skyLight.y);
  float amber = exp(-max(0.,h - .05) * 4.1);
  float scatter = exp(-9. * max(0., 1. - dot(skyDisc, dir)));
  vec3 blue = mix(vec3(.038,.062,.126),vec3(.073,.118,.23),rise);
  vec3 sun = mix(vec3(.86,.231,.085),vec3(1.42,.475,.145),rise);
  // Aerosol scatter is strongest looking into the light. At the same
  // altitude on the shaded side of the valley the sky is still cool.
  float forward = max(0., toward);
  vec3 horizon = mix(vec3(.25,.208,.214), sun, .13 + .87 * forward * forward);
  vec3 air = mix(blue, horizon, amber * amber);
  air += sun * (.11 * silver + .24 * scatter) * (.18 + .82 * amber);
  // Avoid excessive minification in the last few degrees above the horizon.
  float slant = 1. / (.16 + .84 * h);
  float width = .004 * slant;
  vec2 at = dir.xz * (4.5 * slant) + wind;
  vec2 warp = vec2(skyFbm(at * .15, width, 41.),skyFbm(at * .19,width, 13.)) - .5;
  float base = skyFbm(at * .56 + 1.16 * warp, width * 1.6, 21.);
  // Smaller billows shear across the top of the bank. Sample the curled
  // erosion field once per ray and move it across the slab with the wind.
  // Use a non-axis-aligned cell basis so cloud streets have no latitude bands.
  mat2 basis = mat2(.86, .51, -.51, .86);
  vec2 curled = basis * (at + 1.45 * warp);
  // Sweep fragments off the crest rather than scattering bright
  // points over the whole patch. Stretch them along the local wind.
  vec2 fibres = curled * vec2(1.91, 6.24);
  float erosion = skyFbm(fibres, width * 4.2, 47.) - .5;
  vec2 along = basis * light * vec2(1.57, 2.68);
  float shadow = skyFbm(fibres + basis * light * vec2(.297, .97), width * 4.2, 47.) - .5;
  // A second, broader sample follows the solar ray through the bank.
  // Deep folds stay in shadow even where the nearest wisp is thin.
  float bank = skyFbm((at + light * 1.38) * .56 + 1.16 * warp, width * 2.4, 21.);
  float cloudDepth = smoothstep(.35, .69, bank);
  // Low rays that get past the bank light the frayed edges first. Through
  // a longer path the transmitted light shifts from gold towards peach.
  // The blue skylight still reaches the sheltered face of a thick fold.
  float edgeLight = scatter * (1. - .75 * cloudDepth);
  vec3 fringeLight = mix(vec3(1.68,.84,.34), vec3(2.01,.64,.33), amber);
  vec3 diffuse = mix(blue * vec3(.85,.77,.69), horizon, .052 * amber);
  vec3 accum = vec3(0.);
  float transmission = 1.;
  for (int i = 0; i < 5; i++) {
    float z = (float(i) + .5) * .2;
    vec2 p = at + (z - .5) * .62 * dir.xz * slant + warp;
    vec3 q = vec3(basis * p * vec2(1.57, 2.68), 7. + z * 1.43);
    float body = skyNoise(q);
    float detail = mix(skyNoise(q * 2.32),skyNoise(q * 5.47), .34);
    float density = base * .57 + body * .27 + detail * .16 + .32 * erosion;
    density -= .32 * pow(abs(z - .5), 2.);
    float opacity = smoothstep(.451, .677, density + .06 * (alto - .65));
    float occlusion = smoothstep(.35, .665, .39 * base + .61 * skyNoise(q + vec3(along * .34, .15)) + .29 * shadow);
    float lit = exp(-2.48 * occlusion - 1.42 * cloudDepth) * (.46 + .54 * z);
    // More forward scatter where the sun shines through the thin edge.
    // The thin sun-facing fringe transmits gold through the shadowed
    // base. Keep it narrow enough to preserve the cooler gaps overhead.
    float rim = (1. - opacity) * (1. - occlusion) * scatter;
    float fringe = max(0., erosion - shadow) * (1. - opacity);
    vec3 radiance = diffuse * (1. - .27 * occlusion * cloudDepth)
      + sun * (lit * (.21 + .57 * amber + .92 * scatter) + .62 * rim);
    radiance += fringeLight * fringe * edgeLight * (1. - .71 * occlusion);
    float passLight = exp(-opacity * (.74 + .19 * slant));
    accum += transmission * (1. - passLight) * radiance;
    transmission *= passLight;
  }
  // The cloud base stays below the curve shoulder even at the pass's
  // early-morning exposure. The solar disc is added after this extinction.
  float latitude = smoothstep(.0,.26,h);
  vec3 airlight = (air * transmission + accum) * mix(.63,.78,latitude);
  // Warm light leaks through the optically thin upper curls. The long
  // path through the air below the clouds lowers contrast at the horizon.
  float curl = 4. * transmission * (1. - transmission);
  float leak = curl * smoothstep(-.22, .37, erosion - shadow);
  airlight += fringeLight * leak * edgeLight * (.094 + .34 * amber);
  airlight = mix(airlight, horizon * .65, .6 * exp(-9.4 * h));
  if (skyValley.x > .5) {
    // Nikkō. The sky behind the cloud bank is brightest above the
    // eastern saddle. At a grazing angle blue skylight still reaches
    // the underside of a cloud that has lost direct sunlight.
    float east = smoothstep(.12, .98, dot(dir, skyDisc));
    float path = exp(-3.7 * max(0., h - .09));
    float lower = path * (.21 + .79 * east);
    vec3 vault = mix(vec3(.035,.061,.164),vec3(.082,.017,.215),east);
    vec3 gap = mix(vault, vec3(1.28,.159,.008), lower);
    gap += vec3(.88,.254,.011) * scatter * path * path;
    float lit = dot(accum, vec3(.44,.5,.06));
    vec3 shade = mix(vec3(.044,.019,.126),vec3(.239,.015,.074),lower);
    vec3 cloud = shade * (1. - transmission) + vec3(1.18,.097,.014) * lit;
    vec3 bankLight = cloud + gap * transmission;
    bankLight += vec3(.48,.093,.009) * (leak * edgeLight + curl * (.052 + .18 * lower));
    // Break the shelf into cloud streets across the pass. Keep the
    // small curls in the same moving frame as the parent bank. Sample
    // along the solar ray at two distances so a near fold can stay
    // dark even if the next gap sees the sun.
    // The lower deck shears in the wind. Use the same advection for
    // highlights and shadows so the lower wisps stay on the billow.
    // Wind stretches the cloud base more strongly than the sunlit tips.
    // Keep the large density field continuous across both cube seams.
    vec2 drift = vec2(2.66, 5.83);
    vec2 rift = (curled + .6 * warp) * drift + vec2(.72 * erosion,.64 * shadow);
    float scale = width * drift.y * slant;
    vec2 sunStep = basis * light * drift * .102;
    float rolls = skyFbm(rift, scale, 29.);
    float upLight = skyFbm(rift + sunStep, scale, 29.);
    float closeFold = skyNoise(vec3(rift + .37 * sunStep, 29.));
    // A row of smaller cells on the illuminated side of a roll. Their
    // long axis runs across the valley. Project the transverse and radial
    // directions separately: only the latter contracts with elevation.
    vec2 across = vec2(light.y,-light.x);
    vec2 deck = at + warp * 1.51;
    vec2 cell = vec2(dot(deck,across),dot(deck,light)) * vec2(9.85,4.93);
    cell += vec2(erosion + .6*shadow, .67*erosion + rolls);
    cell += vec2(1.16 * (rolls - base), .82 * (upLight - closeFold));
    float footprint = width * max(9.85,4.93 * slant);
    float resolved = 1. - smoothstep(.23,.6,footprint);
    float cap = skyNoise(vec3(cell,14.));
    float shadowCap = skyNoise(vec3(cell + vec2(.03,.49),14.));
    float breakUp = skyNoise(vec3(mat2(1.57,1.18,-1.18,1.57)*cell,19.));
    float small = (breakUp - .5) * (1. - smoothstep(.19,.57,1.96*footprint));
    // Integrate the thickness between the two faces of the bank. A
    // feather of thin vapour before the dense core softens the outline
    // and leaves some amber light travelling through the trailing edge.
    float depth = .88 * rolls + .12 * closeFold + .26 * erosion + .197 * (base - .5)
      + .366 * resolved * (cap - .5) + .184 * small;
    // The last layer of fragments is carried with the wind. Sample
    // towards the sun to distinguish a lit, torn rim from a similarly
    // thin cloud in the shadow of another wisp. Filter before extinction
    // so the smaller reflected sky doesn't show crawling pinholes.
    vec2 shear = mat2(2.73,-1.45,1.45,2.73) * cell;
    shear += vec2(.83 * small + erosion, .64 * (cap-shadowCap));
    float wisps = 1. - smoothstep(.16,.64,3.09*footprint);
    float nearWisp = skyNoise(vec3(shear,32.));
    float sunWisp = skyNoise(vec3(shear+vec2(.28,.48),32.));
    depth += wisps * (.143 * (nearWisp-.5) + .046 * (nearWisp-sunWisp));
    // Where the sun falls on a thin layer, let the low frequency volume
    // show through the broken scud. This keeps the rolls in groups.
    depth += .085 * (.5 - transmission) + .073 * (base - .5);
    float aa = .086 + .151 * footprint;
    float core = smoothstep(.512 - aa, .512 + aa, depth);
    float veil = smoothstep(.365 - aa, .545 + aa, depth);
    float extinction = .86 * core + .14 * veil;
    float through = exp(-extinction * (2.05 + .39 * slant));
    float relief = (cap - shadowCap) * resolved;
    float direct = smoothstep(-.06, .25, rolls - mix(upLight, closeFold, .27)
      + .31 * (erosion - shadow) + .46 * relief + .18 * small);
    float amberLight = (.12 + .88 * east) * (.56 + .44 * path) * (1. - .54 * cloudDepth);
    vec3 underside = shade + vec3(.226,.016,.002) * amberLight * direct;
    float sheltered = extinction * (1. - .81*direct);
    // The edge already in front of another bank receives diffuse sky
    // but little sun. Preserve the cool, rounded undersides where the
    // sun-facing and visible samples both carry substantial liquid.
    float mass = smoothstep(.39,.69,.6 * upLight + .4 * depth);
    underside *= vec3(1.) - vec3(.26,.17,.09) * sheltered * (.68 + .73*mass);
    underside.b += (.022 + .068*mass) * sheltered;
    vec3 shelf = mix(underside,bankLight,through);
    // Light through the thin lip is gold. Extinction reddens it as the
    // ray traverses more condensate on the way to the cloud base.
    float fringe = 4. * through * (1. - through) * amberLight;
    float glint = fringe * (.16 + .84 * direct) * (1. - .44 * mass);
    float scallop = smoothstep(.01,.49,relief) * direct * extinction * amberLight * (1. - .61*mass);
    shelf.b *= 1. - .86 * max(glint, scallop);
    shelf += vec3(.76,.104,.002) * fringe + vec3(2.66,1.11,.006) * glint * glint;
    shelf += vec3(1.26,.232,.003) * scallop;
    shelf += vec3(.121,.041,.001) * lower * through;
    float filtered = east * smoothstep(.034,.18,shelf.g);
    shelf *= vec3(1. + .031*east, 1. - .314*east, 1. - .853*filtered);
    // The long, grazing path through the eastern bank scatters blue
    // out of the gaps. Keep the colder folds facing away from the sun.
    // Light scattered down into the thicker folds stays violet. As
    // the low beam breaks through, the transmitted edge warms to gold.
    float amberEdge = smoothstep(.09,.48,glint + .61*scallop);
    shelf *= vec3(1.) - vec3(0.0530,0.1240,0.0650 + .21*amberEdge) * east;
    float transmitted = (nearWisp-sunWisp) * wisps * extinction;
    float thinRim = max(.0,transmitted) * amberLight * (1. - .73*mass);
    shelf += vec3(1.12,.337,.048) * thinRim * (.37 + .63*direct);
    // The second bounce from the sunward face reaches the underside.
    // Break up the purple shadow with a muted rose return near the pass.
    shelf *= 1. + .47 * transmitted;
    shelf += vec3(.053,.012,.017) * mass * sheltered * lower * (.5 + direct);
    // Light filtering through a thicker bank loses its yellow-green
    // component first. Separate the rose undersides from the slivers
    // directly lit by the disc, retaining the blue of the high vault.
    float cold = mass * sheltered * (.48 + .52 * latitude);
    float cover = clamp(.31*extinction + .69*cold,0.,1.);
    shelf *= vec3(.95,.83,.93) - vec3(.16,.22,.047) * cover;
    shelf += vec3(.015,.004,.024) * cold;
    shelf += vec3(.48,.224,.019) * thinRim * smoothstep(.0,.4,direct);
    // Carry the integrated sky radiance through the foreground bank.
    // Sheltered folds receive diffuse light. Sunlit edges get the longer,
    // warmer path. Keep the light in scene space for paint and wet glass.
    // Sheltered cloud bases face a broad patch of sky, while their
    // thin edges still transmit the low sun. Let the integrated light
    // through so the smaller cells sit inside a larger bank.
    float diffuseShare = .26 + .29 * sheltered;
    vec3 diffuseReturn = mix(airlight, bankLight, .28);
    float bounceY = dot(diffuseReturn, vec3(.2126,.7152,.0722));
    diffuseReturn = mix(diffuseReturn, vec3(bounceY), .30);
    shelf = mix(shelf, diffuseReturn, diffuseShare);
    airlight = mix(shelf, gap, .77 * exp(-10. * h));
  }
  // Thin haze between the camera and the cloud bases. Bright rims
  // retain a warmer fringe while the bulk picks up cool diffuse light.
  float airPath = .052 + .18 * exp(-4. * h);
  airlight = mix(airlight, air, airPath * (1. - .83 * skyValley.x));
  return vec4(airlight, 1. - transmission);
}
vec3 realSky(vec3 dir) {
  float e = asin(clamp(dir.y, -1., 1.)), eh = max(e, 0.);
  vec2 a = normalize(dir.xz + vec2(1e-6, 0.)), l = normalize(skyLight.xz + vec2(1e-6, 0.));
  float toward = dot(a, l);
  float az = acos(clamp(toward, -1., 1.));
  float v = sqrt(eh / (SKY_PI * .5));
  vec2 uv = vec2(az / SKY_PI * ${(SKY_LUT.width - 1).toFixed(1)} / ${SKY_LUT.width.toFixed(1)} + ${(0.5 / SKY_LUT.width).toFixed(6)},
    v * ${(SKY_LUT.height - 1).toFixed(1)} / ${SKY_LUT.height.toFixed(1)} + ${(0.5 / SKY_LUT.height).toFixed(6)});
  vec3 clear = texture2D(skyLut, uv).rgb * skyGain;
  // The sky's light round a cloud: the zenith above, the horizon below it (toward the light warmer at dusk and dawn).
  vec3 zenithSky = texture2D(skyLut, vec2(${(0.5 / SKY_LUT.width).toFixed(6)}, ${(1 - 0.5 / SKY_LUT.height).toFixed(6)})).rgb * skyGain;
  vec3 horizonToward = texture2D(skyLut, vec2(${(0.5 / SKY_LUT.width).toFixed(6)}, ${(0.5 / SKY_LUT.height).toFixed(6)})).rgb * skyGain;
  vec3 horizonAway = texture2D(skyLut, vec2(${(1 - 0.5 / SKY_LUT.width).toFixed(6)}, ${(0.5 / SKY_LUT.height).toFixed(6)})).rgb * skyGain;
  vec3 horizonHere = mix(horizonAway, horizonToward, .5 + .5 * toward);
  // CIE standard overcast: the zenith three times the horizon. The deck's underside in banks: by day the thick, low
  // banks take more of the light from above and stand darker; at night the city's light reaches the low bulges first
  // and they stand lighter against the thin, dark cloud between (the target's rainy night: a lit murk in banks). Its
  // mean stays the deck's own; the banks melt into an even haze toward the horizon.
  float cie = (1. + 2. * sin(eh)) / 3.;
  float night = skyLayers.w;
  vec2 deckLayer = skyLayer(max(dir.y, 0.), 1.);
  vec2 deckAt = dir.xz * deckLayer.x + skyDrift.xy * .6 + vec2(9.,21.) * skyBearing;
  float bank = smoothstep(.28, .74, skyFbm(deckAt * .42, skyTexel(deckLayer) * .42, 31.));
  // A raining deck by day hangs low in heavier banks, lighter and darker patches down to the far roofs (round 27 pass
  // 3: the even grey of a drier deck read as a flat white sky over the wet street).
  float wetDay = skyLayers.z * (1. - night);
  float body = mix(mix(1. + mix(.28, .7, wetDay) * (1. - 2. * bank), .5 + bank, night), 1., 1. - smoothstep(.02, mix(.25, .1, wetDay), eh));
  vec3 over = skyOvercast * cie * body;
  // The city's light: a dome low over the horizon on a clear night; under cloud the deck's underside, rising into the lit
  // haze over the far blocks (five times the zenith's at the horizon; at night 17 times: pass 4, the glow kept low).
  vec3 glow = skyCityGlow * (exp(-eh / .1) * (1. - skyCloud) + skyCloud * (mix(.4, .1, night) + 1.6 * exp(-eh / .15)) * body);
  // Cloud cover up to about half is broken cloud over the clear sky (below); from there the deck closes over it.
  float deckShare = mix(skyCloud, smoothstep(.5, .95, skyCloud), skyBroken);
  vec3 sky = mix(clear, over, deckShare) + glow;
  float open = 1. - deckShare, hidden = 0.;
  // The sun under a layer lights its base (a sunset's clouds); over it the base is its own shade, the sides and the thin
  // edges lit, and a silver edge toward the sun.
  float sunAbove = smoothstep(-.03, .16, skyLight.y);
  float silver = pow(max(dot(dir, skyLight), 0.), 8.);
  // The light from below on a cloud's base: the lit land (about the far ground's radiance) and the city's glow. (Not the
  // horizon toward the sun: its aureole is the sun's own light, which reaches the cloud as skySun*.)
  vec3 below = skyGround * .8 + skyCityGlow * 2.5;
  if (dir.y > 0.) {
    // Cirrus, 10 km up: fibrous streaks combed along the wind, bent and uneven, in patches; lit longest after sunset (pink
    // bands over a blue hour).
    float cirrus = skyLayers.y * open * skyBroken;
    if (cirrus > .005) {
      vec2 layer = skyLayer(dir.y, 10.);
      vec2 q = mat2(.8, .6, -.6, .8) * (dir.xz * layer.x + skyDrift.zw);
      float lod = skyTexel(layer);
      float patches = skyFbm(q * .045, lod * .045, 47.);
      float cut = skyCut(cirrus * .7, .124);
      float share = smoothstep(cut, cut + .14, patches);
      if (share > 0.) {
        // Combed: the fibres bend with a slow warp; along them the noise is stretched twelve times.
        float warp = skyFbm(q * .06, lod * .06, 43.);
        float fib = skyFibres(vec2(q.x * .07 + 2. * warp, q.y * .85 + 5. * warp), lod * .85, 41.);
        float density = share * smoothstep(.36, .64, fib) * .85 * exp(-layer.x / 300.);
        vec3 colour = skyCloudSunAt(2., skySunHigh, dir.xz * layer.x, l) * (.65 + 2.4 * silver) + zenithSky * .9 + below * .3;
        sky = mix(sky, colour, density); hidden += density;
      }
    }
    // Altocumulus, 4.5 km up: a field of cloudlets of uneven size and thickness in loose, wavy rows, in patches over the
    // sky; each lit on its side toward the sun, its thick core grey by day. Where a texel covers a cell the cloudlets
    // merge into the field's veil.
    float alto = skyLayers.x * open * skyBroken;
    if (alto > .005 && skyGlowShare < 1.) {
      vec2 layer = skyLayer(dir.y, 4.5);
      vec2 p = dir.xz * layer.x + skyDrift.zw * .6;
      float lod = skyTexel(layer);
      float field = skyFbm(p * .12, lod * .12, 21.);
      float cut = skyCut(alto, .124);
      float spread = smoothstep(cut, cut + .1, field);
      if (spread > 0.) {
        vec2 q = p * 3.2;
        // Rows across the wind that wave and break; a little noise moves each cloudlet off its grid.
        q += vec2(.6 * sin(q.y * .55 + 9. * field), 0.) + (vec2(skyNoise(vec3(q * .4, 61.)), skyNoise(vec3(q * .4, 67.))) - .5) * 1.1;
        float lodCell = lod * 3.2;
        // Bigger cloudlets inside a patch, small ones at its fringe; each edge eroded by finer noise: heaped, not round.
        float erode = skyFbm(q * 2.3, lodCell * 2.3, 71.);
        vec4 cell = skyCloudlets(q, .32 + .26 * spread, .1 + .6 * lodCell, (erode - .5) * .45);
        float body = cell.x;
        float thick = body * (.45 + .55 * cell.w) * smoothstep(.3, .7, spread);
        float density = mix(body * (.55 + .45 * cell.w) * (.8 + .4 * erode), .4, smoothstep(.25, .8, lodCell)) * spread
          * exp(-layer.x / 200.) * mix(smoothstep(.02, .22, dir.y), 1., skyThin);
        // The side toward the sun (by the offset from the cloudlet's centre, in radii), lit more at its rim.
        float side = clamp(dot(cell.yz, l), -1., 1.);
        float lit = mix(.7 + .3 * side, (.62 + .38 * side) * (1. - .45 * thick) + 1.6 * silver * (1. - thick), sunAbove);
        vec3 colour = skyCloudColour(skyCloudSunAt(1., skySunMid, dir.xz * layer.x, l), lit, thick, zenithSky * 1.2, below);
        density *= 1. - skyGlowShare;
        sky = mix(sky, colour, min(density, 1.)); hidden += density;
      }
    }
    // Cumulus, 1.5 km up: heaps with billowed edges. Each lit by a short look toward the sun through its own field (the
    // cloud standing sunward shades it): by day the thin edges bright and the thick bases grey from below, the flanks
    // toward the sun lit near the horizon; under a low sun the sunward sides lit and the far ones in their own shade.
    float cover = skyCloud * open * skyBroken * (1. - skyGlowShare);
    if (cover > .005) {
      vec2 layer = skyLayer(dir.y, 1.5);
      vec2 p = dir.xz * layer.x + skyDrift.xy;
      float lod = skyTexel(layer);
      float n = skyHeaps(p, lod, 1.);
      float cut = skyCut(cover, .124);
      float density = smoothstep(cut, cut + .04, n);
      if (density > 0.) {
        float thick = smoothstep(cut, cut + .2, n);
        // Three steps of 120 m toward the sun (the steps' cloud without the billows' finest octaves).
        float depth = 0.;
        for (int i = 1; i <= 3; i++) depth += max(skyHeaps(p + l * (.12 * float(i)), lod, 4.) - cut, 0.);
        float shade = exp(-depth * 9.);
        // Near the horizon their sides show: the flanks toward the sun take it whole.
        float flank = 1. - smoothstep(.04, .35, dir.y);
        float sideLit = mix(.25, 1., shade);
        float baseLit = mix(.85, .32, thick) * mix(.6, 1., shade);
        float lit = mix(.68 + .32 * shade, mix(baseLit, sideLit, flank) + 1.8 * silver * (1. - thick), sunAbove);
        vec3 colour = skyCloudColour(skyCloudSunAt(0., skySunLow, dir.xz * layer.x, l), lit, thick, zenithSky * 1.5, below);
        density *= exp(-layer.x / 120.);
        sky = mix(sky, colour, density); hidden += density;
      }
    }
    if (skyGlowShare > 0.) {
      vec4 cloud = skyAfterglow(dir, toward, silver, alto);
      float share = skyGlowShare * smoothstep(0., .048, dir.y);
      sky = mix(sky, cloud.rgb, .95 * share);
      hidden += cloud.a * share;
    }
    // Under a raining deck: ragged scud, lower and faster, darker by day, lit by the city at night.
    float scud = skyLayers.z * deckShare;
    if (scud > .005) {
      vec2 layer = skyLayer(dir.y, .6);
      vec2 p = dir.xz * layer.x + skyDrift.xy * 1.8;
      float n = skyFbm(vec2(p.x * .55, p.y * .9), skyTexel(layer) * .9, 51.);
      float density = smoothstep(.56, .8, n) * scud * mix(.7, 1., wetDay) * smoothstep(0., mix(.12, .05, wetDay), eh);
      // At night lit by the city's glow near the horizon only (round 27 pass 4: lit by it to the zenith, the scud laid an
      // orange-brown sheet over the deck).
      vec3 colour = mix(over * .62, over * .9 + skyCityGlow * mix(2.2, .6, smoothstep(.02, .12, eh)), night);
      sky = mix(sky, colour, density);
    }
  }
  // A damp night after the squall. The high veil moves with the cirrus,
  // seen through rents in the faster low stratus. Use the same air and
  // cloud field in the background, the paint probe and the road.
  if (night > .01 && dir.y > 0. && skyBroken > 0.) {
    float path = 1. / (.116 + .884 * dir.y);
    vec2 p = dir.xz * (1.74 * path) + vec2(9.,21.) * skyBearing;
    vec2 low = p + skyDrift.xy * .92;
    float warp = skyFbm(low * .43, .004 * path, 3.);
    vec2 folds = low * vec2(1.06,1.43) + 1.36 * warp;
    float bankCover = skyFbm(folds, .009 * path, 45.);
    vec2 torn = low * 4.2 + vec2(warp,bankCover) * 2.;
    float fine = skyFbm(torn, .024 * path, 13.);
    // Compare the body and its frayed silhouette with their density a
    // short distance towards the light. The far side falls into shadow.
    float mass = skyNoise(vec3(folds + l * vec2(.43,.58), 45.));
    float fringe = skyNoise(vec3(torn + l * .61, 13.));
    float depth = .26 * warp + .44 * bankCover + .30 * fine;
    float clearing = open * (1. - skyLayers.z);
    float cover = smoothstep(.388, .599, depth - .062 * clearing);
    float facing = .58 * (bankCover - mass) + .42 * (fine - fringe);
    float side = smoothstep(-.085, .29, facing);
    float rim = 4. * cover * (1. - cover) * side;
    float haze = exp(-4.4 * dir.y);
    float lunar = max(0., dot(skyLight,dir));
    float scatter = lunar * lunar * (.32 + .68 * silver);
    // A wind-stretched, thin upper sheet. Fade its high frequencies
    // into the long slant through the haze just above the skyline.
    vec2 fibres = mat2(.8, .6, -.6, .8) * (p + skyDrift.zw);
    float veil = skyFibres(fibres * vec2(1.57,5.39) + vec2(0.,warp), .036 * path, 37.);
    vec3 blue = vec3(.009,.016,.063) + vec3(.032,.043,.101) * haze;
    vec3 gap = sky * vec3(.18,.23,.36) + blue * (.79 + .48 * veil);
    gap += vec3(.024,.041,.08) * scatter * (.32 + veil) * (1. - skyLayers.z);
    // Sodium from the street reaches the lower folds. The brightest
    // cool light penetrates the thin edge facing the moon.
    vec3 base = vec3(.012,.021,.058) + vec3(.058,.03,.018) * haze;
    vec3 light = vec3(.016,.031,.057) + vec3(.018,.016,.016) * haze;
    vec3 cloud = base + light * ((.2 + .94 * side) * (.3 + .7 * fine) + haze);
    cloud += vec3(.017,.024,.041) * fringe * haze;
    // The low underside catches sodium light from the town. Its short
    // vertical reach leaves clear gaps and the upper sky indigo.
    cloud += skyCityGlow.r * vec3(1.,.48,.16) * haze * haze * (.6 + bankCover);
    vec3 banks = mix(gap, cloud, cover) + vec3(.024,.037,.058) * rim * (.52 + .86 * scatter);
    if (skyValley.y > .5) {
      // Clear gaps between the clouds reflect a much colder source than
      // the low, backlit banks. Rain brings back the overcast dome.
      vec3 cool = gap * vec3(.27,.294,.91);
      vec3 low = cloud * vec3(.395,.443,.98);
      // Sodium light reaches the ragged lower edge of each fold. Use
      // the already advected density difference to keep dark pockets
      // and handle the thin, torn edges distinctly from the body.
      float under = smoothstep(-.08,.15,fine - fringe);
      low += vec3(.087,.027,.132) * haze * (.12 + side * (.41 + .96 * under));
      vec3 edge = vec3(.039,.032,.108) * rim * (.22 + .6 * under + scatter);
      // The underside breaks into short curls as cold air moves
      // through a gap. Resolve the same folds in the wet road probe.
      float curl = smoothstep(-.17,.17,fine - fringe) * cover;
      vec3 reflected = vec3(.046,.009,.094) * haze * haze * curl;
      // Torn lower deck against the last indigo light above the pass.
      // Keep its small projections on the ragged boundary only.
      vec2 shear = mat2(.92,-.39,.39,.92) * torn * vec2(3.87,5.23);
      float form = skyNoise(vec3(shear,26.));
      float filigree = skyNoise(vec3(shear + l * .68,26.));
      float wisp = (form - .5) * (1. - smoothstep(.24,.60,.084 * path));
      float thin = 4. * cover * (1. - cover);
      float pocket = smoothstep(.115,.91,cover + 1.67 * wisp * thin);
      // Transmitted light survives at the thin edge of an isolated
      // cloud. The same edge in front of a deeper fold stays in shade.
      float backBank = smoothstep(.35,.76,.58 * mass + .42 * fringe);
      edge *= (.28 + 1.16 * smoothstep(-.12,.4,form - filigree)) * (1. - .69 * backBank);
      low *= (.54 + .46*under) * (1. - .22*backBank);
      // Preserve the violet edge between the bank and the lights below.
      low += vec3(.045,.005,.109) * (1. - under) * (thin + .31*haze);
      // Keep the magenta spill low, behind the saddle. Openings in
      // the upper bank receive the much colder light above the town.
      float valleyHaze = haze * (.64 + .36*haze) * (.46 + .54*veil);
      vec3 twilight = vec3(.075,.013,.193) * valleyHaze;
      vec3 foldsLit = mix(cool, low, pocket) + edge * (.42 + pocket) + reflected * pocket;
      vec3 higher = mix(vec3(.37,.73,.88),vec3(.62,.86,.95),pocket);
      vec3 valley = higher * foldsLit + twilight;
      // The suspended droplets also scatter the more neutral light of
      // the air between the tree line and the low cloud.
      valley = mix(valley, vec3(dot(valley, vec3(.2126,.7152,.0722))), .14 + .16 * haze);
      banks = mix(banks, valley, clearing);
    }
    float weight = night * smoothstep(.0,.09,dir.y) * (1. - .69 * skyLayers.z);
    // Limit visibility through the low cloud without blacking out
    // the higher veil. Use the same density for the distant lamps' sky.
    float damp = smoothstep(.22,.96,skyCloud);
    float backlight = (.32 + .68 * side) * (1. - cover) * (1. - bankCover);
    vec3 rainHaze = mix(vec3(.023,.029,.045), skyCityGlow + vec3(.017,.018,.022), haze);
    banks = mix(banks, rainHaze, damp * (.18 + .27 * haze));
    banks += vec3(.018,.023,.031) * scatter * backlight * (1. - damp);
    sky = mix(sky, banks, weight);
  }
  // The disc is 0.53 degrees wide with a soft limb.
  float c = dot(dir, skyDisc);
  float veil = exp(-2.4 * min(1.,hidden));
  // Forward scattering around the disc, lit only when the sun is present.
  float solar = smoothstep(.001,1.,skySun.r) * open;
  float angle = max(0.,1. - c);
  vec3 aureole = mix(vec3(1.2,.73,.37), vec3(.86,.39,.103), skyGlowShare);
  sky += solar * aureole * veil / (1. + (370. + 380. * skyGlowShare) * angle);
  // Narrow aureole through the eastern pass, outside the solar limb.
  // Keep the disc's angular diameter unchanged for the reflection probe.
  if (skyValley.x > .5)
    sky += solar * veil * vec3(5.2,2.77,.38) / (1. + 5850. * angle);
  sky += skySun * smoothstep(.999987, .999991, c) * open * veil;
  // Below the horizon: the haze thickens into the far ground (smoothstep's edges in order: GLSL ES leaves e0 > e1 undefined).
  // Bounded under the half float's 65504 (the day sun's disc).
  return min(mix(sky, skyGround, 1. - smoothstep(-.06, 0., e)), vec3(6e4));
}`;
