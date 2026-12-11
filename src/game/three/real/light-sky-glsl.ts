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
uniform sampler2D skyCloudLut;  // the sun's light on a cloud by its own sun's elevation (rows: 1.5, 4.5, 10 km)
uniform vec2 skyCloudSun;       // x: that light's scale (0: the uniforms below, the moon's), y: the sun's elevation overhead (rad)
uniform float skyThin;          // the altocumulus kept toward the horizon (1 all)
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
  return mix(mix(mix(skyHash(i), skyHash(i + vec3(1, 0, 0)), f.x), mix(skyHash(i + vec3(0, 1, 0)), skyHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(skyHash(i + vec3(0, 0, 1)), skyHash(i + vec3(1, 0, 1)), f.x), mix(skyHash(i + vec3(0, 1, 1)), skyHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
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
// The cube's texel (rad: a face's 90 degrees over 512, a little more toward its corners) at the layer, in km, the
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
  vec2 deckAt = dir.xz * deckLayer.x + skyDrift.xy * .6;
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
    if (alto > .005) {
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
        sky = mix(sky, colour, min(density, 1.)); hidden += density;
      }
    }
    // Cumulus, 1.5 km up: heaps with billowed edges. Each lit by a short look toward the sun through its own field (the
    // cloud standing sunward shades it): by day the thin edges bright and the thick bases grey from below, the flanks
    // toward the sun lit near the horizon; under a low sun the sunward sides lit and the far ones in their own shade.
    float cover = skyCloud * open * skyBroken;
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
  // The sun's disc (0.53 degrees across: its edge from 0.24 to 0.29 degrees off centre) with a little limb darkening.
  float c = dot(dir, skyLight);
  sky += skySun * smoothstep(.999987, .999991, c) * open * max(1. - hidden, 0.);
  // Below the horizon: the haze thickens into the far ground (smoothstep's edges in order: GLSL ES leaves e0 > e1 undefined).
  // Bounded under the half float's 65504 (the day sun's disc).
  return min(mix(sky, skyGround, 1. - smoothstep(-.06, 0., e)), vec3(6e4));
}`;
