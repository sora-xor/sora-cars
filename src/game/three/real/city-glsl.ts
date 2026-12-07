/**
 * GLSL of the real picture's city (round 26, CITY): the facades' finishes and the rooms behind the windows.
 *
 * Everything is filtered by its own screen footprint (box-filtered joints, tile tones that fade to their mean), so a
 * facade receding down the street turns to an even texture instead of crawling at 250 km/h.
 */

/** Hashes, value noise and the box-filtered joint function. Prefix `rc`. */
export const RC_COMMON_GLSL = /* glsl */ `
float rcHash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float rcHash1(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
float rcNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(rcHash(i), rcHash(i + vec2(1., 0.)), u.x), mix(rcHash(i + vec2(0., 1.)), rcHash(i + vec2(1., 1.)), u.x), u.y);
}
float rcFbm(vec2 p) { return rcNoise(p) * .55 + rcNoise(p * 2.13 + 7.1) * .3 + rcNoise(p * 4.37 + 3.3) * .15; }
// The integral from 0 to x of a joint indicator: joints \`j\` wide centred on every multiple of the period \`p\`.
float rcJointI(float x, float p, float j) {
  float k = floor(x / p), r = x - k * p;
  return k * j + min(r, j * .5) + max(r - (p - j * .5), 0.);
}
// The share of joint over a footprint \`w\` wide round x: an exact box filter, so a course finer than a pixel is its mean.
float rcJoint(float x, float p, float j, float w) {
  w = max(w, 1e-5);
  return (rcJointI(x + w * .5, p, j) - rcJointI(x - w * .5, p, j)) / w;
}
// Schlick's Fresnel for a dielectric of normal-incidence reflectance f0.
float rcFresnel(float f0, float cosTheta) { float k = 1. - clamp(cosTheta, 0., 1.); float k2 = k * k; return f0 + (1. - f0) * k2 * k2 * k; }
`;

/**
 * The facade finish. Inputs: `m` metres on the face (x along, y up from the lot's grade), `fw` the footprint of a
 * pixel in metres (per axis), `pattern` (WALL_PATTERN rounded), `sheet` (painted iron sheet), `world` (world position).
 * Out: `albedo` multiplier, `height` (m, for the bump), `rough` roughness, `gloss` (0-1, wet reflectivity), `glazed`,
 * `tilt` (each tile's or panel's own small lean off the wall's plane, along and up, in radians: no wall of glazed tile is
 * flat, so the lamps and the sky glow break on it tile by tile and its grid shows at night), `jointMean` (the joints' share
 * of the face, the mean `joint` filters to: the night fill's occlusion in the joints keeps the wall's mean by it) and
 * `resolved` (1 where single tiles cover pixels, 0 where only their mean shows).
 */
export const RC_FACADE_GLSL = /* glsl */ `
struct RcFinish { float tone; float height; float rough; float gloss; float glazed; float joint; vec2 tilt; float jointMean; float resolved; };
// Round 26 (rcOpt7.y, realCity.stucco): painted boards and precast panels weather by day as the period's walls do, in
// broad stains and long runs down the face from the roof's edge and the ledges.
float rcWeathered(vec2 m, vec3 world) {
  float stain = rcFbm(m / vec2(2.3, 1.4) + world.xz * .011 + 5.3);
  float runs = rcNoise(vec2(m.x * 1.3 + world.x * .02 + world.z * .02, m.y * .08));
  return 1. - rcOpt7.y * (.14 * smoothstep(.5, .85, stain) + .12 * smoothstep(.55, .9, runs));
}
RcFinish rcFinish(vec2 m, vec2 fw, float pattern, bool sheet, vec3 world, float wet) {
  RcFinish f = RcFinish(1., 0., .9, 0., 0., 0., vec2(0.), 0., 1.);
  // x: unit along; y: course height; z: stagger; w: joint width (m). Real sizes: 二丁掛け tile 227 x 60, brick 210 x 60,
  // cladding panels, 45 mm mosaic, lapped boards 210, sheet ribs 76 mm.
  vec4 unit = pattern < .5 ? vec4(0.) : pattern < 1.5 ? vec4(.235, .068, .5, .009) : pattern < 2.5 ? vec4(.22, .07, .5, .011)
    : pattern < 3.5 ? vec4(.9, 0., 0., .012) : pattern < 4.5 ? vec4(1.8, 1.2, 0., .016) : pattern < 5.5 ? vec4(.05, .05, 0., .0045)
    : vec4(0., .21, 0., .012);
  if (pattern < .5) {
    // Mortar-washed stucco / painted concrete: broad blotches, fine trowel texture; round 26 (rcOpt7.y, realCity.stucco)
    // a storey-scale wash and the sprayed finish (吹付けタイル) of the period's walls as relief: a stipple of 2-4 cm bumps,
    // gone where it is sub-pixel.
    float blotch = rcFbm(m / vec2(1.7, 1.1) + world.xz * .013);
    float fine = 1. - smoothstep(.02, .08, max(fw.x, fw.y)), stipple = 1. - smoothstep(.008, .03, max(fw.x, fw.y));
    float wash = rcNoise(vec2(m.x * .21 + world.x * .01, m.y * .09 + world.z * .01));
    f.tone = 1. - mix(.16, .2, rcOpt7.y) * smoothstep(.45, .85, blotch) - .1 * rcOpt7.y * (wash - .5) + mix(.05, .06, rcOpt7.y) * (rcNoise(m * 7.3) - .5) * fine;
    float bump = rcNoise(m * 31.) * .6 + rcNoise(m * 67. + 3.1) * .4;
    f.height = (bump - .5) * .003 * stipple * rcOpt7.y;
    f.rough = .88; f.gloss = .02;
    return f;
  }
  float row = unit.y > 0. ? floor(m.y / unit.y) : 0.;
  float along = unit.x > 0. ? (m.x + row * unit.z * unit.x) / unit.x : 0.;
  float jy = unit.y > 0. ? rcJoint(m.y, unit.y, unit.w, fw.y * 1.2) : 0.;
  float jx = unit.x > 0. ? rcJoint(m.x + row * unit.z * unit.x, unit.x, unit.w, fw.x * 1.2) : 0.;
  float joint = clamp(jx + jy - jx * jy, 0., 1.);
  // How far a single tile is resolved (1: many pixels; 0: under a pixel, so only its mean shows).
  float resolved = 1. - smoothstep(.25, .7, max(fw.x / max(unit.x, 1e-3), fw.y / max(unit.y, 1e-3)));
  float id = rcHash(vec2(floor(along), row) + floor(world.xz * .07));
  f.joint = joint;
  float jmx = unit.x > 0. ? unit.w / unit.x : 0., jmy = unit.y > 0. ? unit.w / unit.y : 0.;
  f.jointMean = jmx + jmy - jmx * jmy;
  f.resolved = resolved;
  if (pattern < 2.5 || (pattern > 4.5 && pattern < 5.5)) {
    // Glazed tile or brick: each tile its own tone and glaze, recessed grey joints.
    bool brick = pattern > 1.5 && pattern < 2.5;
    float spread = brick ? .22 : .14;
    f.tone = mix(1., .88 + spread * id + .05 * rcNoise(vec2(along * .5, row * .3)), resolved);
    f.tone = mix(f.tone, brick ? .7 : 1.25, joint);
    f.height = -joint * .004;
    f.glazed = brick ? 0. : 1. - joint;
    f.rough = brick ? mix(.78, .9, joint) : mix(.3 + .14 * id * resolved, .85, joint);
    f.gloss = brick ? .03 : mix(.12 + .08 * id * resolved, .02, joint);
    // Each glazed tile set a little off true (up to about 2.5 degrees; a brick hardly), gone where tiles are sub-pixel.
    vec2 lean = vec2(rcHash(vec2(floor(along) * 1.7 + 3.1, row * .9 + 11.)), rcHash(vec2(row * 2.3 + 5.7, floor(along) * .6 + 1.3))) - .5;
    f.tilt = lean * (brick ? .012 : .085) * resolved * (1. - joint);
  } else if (pattern < 3.5) {
    if (sheet) {
      // Corrugated iron: ribs 76 mm apart, their slope in the bump, laps every 1.82 m, rust blooms.
      float rib = .076, w = fw.x / rib;
      float wave = sin(m.x / rib * 6.2832) * (1. - smoothstep(.3, .6, w));
      f.height = wave * .009;
      float lap = rcJoint(m.y, 1.82, .02, fw.y);
      float bloom = rcNoise(m / vec2(.55, 2.1)) * .6 + rcNoise(m / vec2(.16, 1.1) + 5.) * .4;
      float rust = smoothstep(.62, .76, bloom + .3 * (1. - smoothstep(.15, 2.4, m.y)) + (rcNoise(world.xz / 19.) - .5) * .34);
      f.tone = 1. - lap * .3 - rust * .2;
      f.rough = mix(.45, .85, rust); f.gloss = mix(.18, .03, rust);
      f.glazed = -rust; // negative: rust (the material reads it as an oxide tint)
    } else {
      // Vertical seams: painted board or metal panels.
      f.tone = (1. - joint * .45 + .06 * (id - .5) * resolved) * rcWeathered(m, world);
      f.height = -joint * .006; f.rough = .6; f.gloss = .08;
    }
  } else if (pattern < 4.5) {
    // Cladding panels (precast concrete): dark sealant joints, form-tie holes on a 600 x 450 grid, each panel its tone.
    f.tone = (mix(1., .9 + .16 * id, resolved) - joint * .5) * rcWeathered(m, world);
    f.tilt = (vec2(rcHash(vec2(floor(along) + 7.3, row + 2.1)), rcHash(vec2(row + 4.4, floor(along) + 9.2))) - .5) * .02 * resolved;
    vec2 tie = abs(fract(m / vec2(.6, .45)) - .5) * vec2(.6, .45);
    float hole = (1. - smoothstep(.012, .012 + max(fw.x, fw.y), length(tie))) * (1. - smoothstep(.02, .05, max(fw.x, fw.y)));
    f.tone *= 1. - hole * .35;
    f.height = -joint * .008 - hole * .006; f.rough = .82; f.gloss = .03;
  } else {
    // Lapped timber boards: each board's lower edge shadows the one below; grain from the scan.
    float fromBottom = fract(m.y / unit.y) * unit.y;
    float lip = 1. - smoothstep(0., max(.012, fw.y * 1.5), fromBottom);
    f.tone = 1. - lip * .35 + .1 * (rcHash(vec2(row, 3.)) - .5) * resolved;
    f.height = fromBottom * .08 - lip * .01; f.rough = .8; f.gloss = .02;
  }
  return f;
}
`;

/**
 * The rooms behind the windows (interior mapping, one ray-box per pane in the pane's own frame from screen derivatives).
 * Needs RC_COMMON_GLSL, the uniform `rcRooms` (the photographic back-wall atlas, 4 x 4) and `rcRoomsReady`.
 *
 * `rcRoom(o, d, dims, seed, kind, light, mpp, distanceM, albedo)`: o the entry point on the glass (m from the pane's lower left, z 0),
 * d the ray in the pane frame (x along, y up, z inward, d.z > 0), dims the pane (m), light the room's lamp colour times
 * level (0: unlit). Returns the radiance seen; `albedo` gets the lit albedo, which shows by day.
 */
export const RC_ROOM_GLSL = /* glsl */ `
vec4 rcRoomAtlas(vec2 cell, vec2 at, float lod) {
  // A back-wall cell of the 4 x 4 atlas, inside a small margin (the gutters are cut away by the build).
  // Rows counted from the atlas's top; the texture's v runs up (flipY), as \`at\` does (floor 0, ceiling 1).
  vec2 uv = (vec2(cell.x, 3. - cell.y) + vec2(.02) + clamp(at, 0., 1.) * .96) / 4.;
  return textureLod(rcRooms, uv, lod);
}
vec3 rcRoom(vec3 o, vec3 d, vec2 dims, float seed, float kind, vec3 light, float mpp, float distanceM, out vec3 albedoOut) {
  bool office = kind > .5 && kind < 1.5, lobby = kind > 3.5, home = kind < .5;
  float h1 = fract(seed * 517.37 + .13), h2 = fract(seed * 911.71 + .57), h3 = fract(seed * 263.9 + .71);
  // The room's box (m, the pane's lower left at the origin): wider than the pane, floor under the sill, ceiling over the head.
  float sill = lobby ? .05 : dims.y > 1.85 ? .08 : .88;
  // An office is open plan: it runs on past the pane (its photographs repeat every 4.5 m along it), so a driving view
  // down the facade looks along the floor into the depth, not at a plaster wall beside each pane.
  float x0 = -(office ? 4.2 : lobby ? 2.2 : .45), x1 = dims.x - x0;
  float y0 = -sill, y1 = dims.y + (office ? .42 : lobby ? .7 : .3);
  float D = office ? 5.6 + 1.6 * h3 : lobby ? 7. : 3.4 + .8 * h3;
  // A ray parallel to a pair of walls never meets them (the back wall bounds it).
  float tz = (D - o.z) / max(d.z, 1e-4);
  float tx = d.x > 1e-5 ? (x1 - o.x) / d.x : d.x < -1e-5 ? (x0 - o.x) / d.x : tz;
  float ty = d.y > 1e-5 ? (y1 - o.y) / d.y : d.y < -1e-5 ? (y0 - o.y) / d.y : tz;
  float t = min(tx, min(ty, tz));
  vec3 p = o + d * t;
  float aa = mpp * (distanceM + t) / max(distanceM, .01);
  vec3 alb; float lamp = 0.;
  // The light falling on a point of the room: bright under the ceiling, falling toward the floor and the back.
  float fall = mix(.55, 1., smoothstep(y0, y1, p.y)) * mix(1., .72, clamp(p.z / D, 0., 1.));
  if (t == tz) {
    // The back wall: the photographic atlas (offices rows 0-1, homes rows 2-3), its width spread over the room's.
    vec2 cell = vec2(floor(h1 * 4.), home ? 2. + step(.5, h2) : step(.5, h2));
    float span = office ? 4.5 : x1 - x0, bay = floor((p.x - x0) / span);
    if (office) cell.x = mod(cell.x + bay, 4.);
    vec2 at = vec2((p.x - x0 - bay * span) / span, (p.y - y0) / (y1 - y0));
    float lod = log2(max(aa * 380. / max(span, .5), 1.));
    alb = rcRoomsReady > .5 ? rcRoomAtlas(cell, at, lod).rgb * .9 : vec3(.45, .42, .38);
    fall = 1.;
  } else if (t == ty && d.y > 0.) {
    // The ceiling: offices a grid of acoustic tiles with rows of twin-tube fittings; homes a plain ceiling with a ring lamp.
    alb = vec3(.62, .62, .6);
    fall = .45;
    if (office || lobby) {
      vec2 g = abs(fract(p.xz / .6) - .5) * .6;
      alb *= 1. - .25 * (1. - smoothstep(.006, .006 + aa, min(g.x, g.y)));
      float rowZ = fract((p.z - .9) / 1.8) * 1.8, alongX = fract((p.x + 10.) / 1.85) * 1.85;
      float fitting = (1. - smoothstep(.09, .09 + aa, abs(rowZ - .9))) * (1. - smoothstep(.62, .62 + aa, abs(alongX - .92)));
      lamp = fitting * 3.2;
    } else {
      vec2 c = vec2((x0 + x1) * .5 + (h2 - .5) * .6, D * .45);
      float r = length(p.xz - c);
      lamp = (1. - smoothstep(.2, .2 + aa, r)) * (h3 < .5 ? 3. : 2.2);
      alb *= 1. + .4 * (1. - smoothstep(.2, 1.4, r));
    }
  } else if (t == ty) {
    // The floor: vinyl tile in offices, tatami or boards in homes.
    vec2 g = abs(fract(p.xz / (home ? vec2(.9, 1.8) : vec2(.3))) - .5);
    alb = (home ? vec3(.42, .36, .22) : vec3(.2, .22, .2)) * (1. - .2 * step(.47, max(g.x, g.y)));
    fall = .8;
  } else {
    // A side wall: painted plaster; offices steel cabinets along its foot, homes a tansu. Seen at a driving angle a near
    // room is mostly side wall: there it shows another of the atlas's photographs (shelves, a calendar, a doorway)
    // along its depth, a little darker than the back wall.
    alb = home ? vec3(.62, .55, .44) : vec3(.6, .6, .56);
    float wallPhoto = rcRoomsReady > .5 ? 1. - smoothstep(.02, .045, aa) : 0.;
    if (wallPhoto > 0.) {
      vec2 cell2 = vec2(floor(fract(h1 + .5 + (d.x > 0. ? .25 : 0.)) * 4.), home ? 2. + step(.5, fract(h2 + .5)) : step(.5, fract(h2 + .5)));
      vec2 at2 = vec2(clamp(p.z / D, 0., 1.), (p.y - y0) / (y1 - y0));
      alb = mix(alb, rcRoomAtlas(cell2, at2, log2(max(aa * 380. / max(D, .5), 1.))).rgb * .8, wallPhoto);
    }
    float tall = office ? 1.1 : .9;
    float cabinet = step(p.y, y0 + tall) * step(.6, p.z) * step(p.z, D - .5);
    float drawers = 1. - .4 * (1. - smoothstep(.01, .01 + aa, abs(fract((p.y - y0) / .37) - .5) * .37 - .17));
    alb = mix(alb, (office ? vec3(.36, .37, .37) : vec3(.3, .18, .1)) * drawers, cabinet);
  }
  // Offices: rows of desks at .72 m, their tops catching the tubes, their fronts dark.
  if (office || lobby) {
    float yd = y0 + .72;
    if (d.y < 0. && o.y > yd) {
      float td = (yd - o.y) / d.y;
      vec3 q = o + d * td;
      float band = fract((q.z - 1.3) / 2.4);
      if (td < t && q.z > 1.3 && q.z < D - .8 && band < .55 && q.x > x0 + .5 && q.x < x1 - .5) {
        t = td; p = q;
        float paper = step(.6, rcHash(floor(q.xz / vec2(.45, .3)) + seed * 13.)) * .25;
        alb = vec3(.42, .45, .42) + paper; fall = .95; lamp = 0.;
      }
    }
    float tf = (1.3 - o.z) / d.z;
    vec3 f = o + d * tf;
    if (tf < t && tf > 0. && f.y < yd && f.y > y0 && f.x > x0 + .5 && f.x < x1 - .5) {
      t = tf; p = f; alb = vec3(.16, .17, .17); fall = .5; lamp = 0.;
    }
  }
  albedoOut = alb * fall;
  return alb * light * fall + light * lamp;
}
`;
